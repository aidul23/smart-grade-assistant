from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlmodel import Session, select

from app.db.session import get_session
from app.models.assessment import Assessment
from app.models.question import Question
from app.models.submission import Submission, SubmissionAnswer
from app.schemas.assessments import AssessmentCreate, AssessmentRead, AssessmentUpdate
from app.schemas.submissions import BulkUploadSubmissionsResponse, BulkUploadFileRow
from app.schemas.evaluations import BatchEvaluationResponse
from app.services.evaluations.descriptive_evaluation_service import (
    get_batch_results_for_assessment,
    run_batch_evaluation_for_assessment,
)

import io
import os
import re
import zipfile
from typing import List, Tuple

from pypdf import PdfReader

router = APIRouter()


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    parts: List[str] = []
    for p in reader.pages:
        t = p.extract_text() or ""
        t = t.strip()
        if t:
            parts.append(t)
    return "\n".join(parts).strip()


def _parse_bulk_filename(filename: str, questions: List[Question]) -> tuple[str, int, int]:
    """
    Returns: (student_name, question_index_1_based, question_id)
    Filename convention (v1 MVP):
      - Must include a question token: `q1`, `q2`, ... or `question1`, `qid<questionId>`.
      - Tokens are separated by `_`, `-`, or whitespace.
      - Student name is everything else.
    Examples:
      - `john_doe_q1.pdf`
      - `mary-q2.pdf`
      - `studentX_qid123.pdf`  (uses actual question id)
    """
    base = os.path.basename(filename)
    stem = re.sub(r"\.[^.]+$", "", base).strip()
    tokens = [t for t in re.split(r"[_\-\s]+", stem) if t]

    q_id = None
    q_index = None
    used_q_token_idx: int | None = None

    for i, tok in enumerate(tokens):
        m_id = re.match(r"(?i)^qid(\d+)$", tok)
        if m_id:
            q_id = int(m_id.group(1))
            q_index = None
            used_q_token_idx = i
            break

    if q_id is None:
        for i, tok in enumerate(tokens):
            m = re.match(r"(?i)^(q|question)(\d+)$", tok)
            if m:
                q_index = int(m.group(2))
                q_id = None
                used_q_token_idx = i
                break

    student_tokens = [t for i, t in enumerate(tokens) if i != used_q_token_idx]
    student_name = " ".join(student_tokens).strip()
    student_name = re.sub(r"\s+", " ", student_name)

    if not student_name:
        # Avoid empty names; allow downstream review.
        student_name = "unknown_student"

    if q_id is not None:
        question_ids = {q.id for q in questions if q.id is not None}
        if q_id not in question_ids:
            raise ValueError(f"question_id_not_in_assessment:{q_id}")
        q_obj = next(q for q in questions if q.id == q_id)
        q_index = questions.index(q_obj) + 1
        return student_name, int(q_index), int(q_id)

    if q_index is None:
        if len(questions) == 1:
            only = questions[0]
            return student_name, 1, int(only.id or 0)
        raise ValueError("question_token_missing")

    if q_index < 1 or q_index > len(questions):
        raise ValueError(f"question_index_out_of_range:{q_index}")

    q_obj = questions[q_index - 1]
    return student_name, q_index, int(q_obj.id or 0)


async def _iter_pdf_items_from_upload(files: List[UploadFile]) -> List[tuple[str, bytes]]:
    pdf_items: List[tuple[str, bytes]] = []
    for f in files:
        raw = await f.read()
        lowered = (f.filename or "").lower()
        if lowered.endswith(".zip"):
            z = zipfile.ZipFile(io.BytesIO(raw))
            for name in z.namelist():
                if name.endswith("/") or not name.lower().endswith(".pdf"):
                    continue
                pdf_items.append((name, z.read(name)))
        else:
            if not lowered.endswith(".pdf"):
                continue
            pdf_items.append((f.filename or "uploaded.pdf", raw))
    return pdf_items


@router.post("", response_model=AssessmentRead)
def create_assessment(
    payload: AssessmentCreate,
    session: Session = Depends(get_session),
) -> AssessmentRead:
    assessment = Assessment(**payload.model_dump())
    session.add(assessment)
    session.commit()
    session.refresh(assessment)
    return AssessmentRead.model_validate(assessment)


@router.get("", response_model=List[AssessmentRead])
def list_assessments(
    course_id: int | None = Query(default=None),
    session: Session = Depends(get_session),
) -> List[AssessmentRead]:
    stmt = select(Assessment)
    if course_id is not None:
        stmt = stmt.where(Assessment.course_id == course_id)
    assessments = session.exec(stmt).all()
    return [AssessmentRead.model_validate(a) for a in assessments]


@router.get("/{assessment_id}", response_model=AssessmentRead)
def get_assessment(assessment_id: int, session: Session = Depends(get_session)) -> AssessmentRead:
    assessment = session.get(Assessment, assessment_id)
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")
    return AssessmentRead.model_validate(assessment)


@router.put("/{assessment_id}", response_model=AssessmentRead)
def update_assessment(
    assessment_id: int,
    payload: AssessmentUpdate,
    session: Session = Depends(get_session),
) -> AssessmentRead:
    assessment = session.get(Assessment, assessment_id)
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(assessment, k, v)

    session.add(assessment)
    session.commit()
    session.refresh(assessment)
    return AssessmentRead.model_validate(assessment)


@router.delete("/{assessment_id}")
def delete_assessment(assessment_id: int, session: Session = Depends(get_session)) -> dict:
    assessment = session.get(Assessment, assessment_id)
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")

    session.delete(assessment)
    session.commit()
    return {"deleted": assessment_id}


@router.post("/{assessment_id}/batch-evaluate", response_model=BatchEvaluationResponse)
def batch_evaluate_assessment(
    assessment_id: int,
    session: Session = Depends(get_session),
) -> BatchEvaluationResponse:
    return run_batch_evaluation_for_assessment(session, assessment_id=assessment_id)


@router.get("/{assessment_id}/batch-results", response_model=BatchEvaluationResponse)
def batch_results_assessment(
    assessment_id: int,
    session: Session = Depends(get_session),
) -> BatchEvaluationResponse:
    return get_batch_results_for_assessment(session, assessment_id=assessment_id)


@router.post(
    "/{assessment_id}/bulk-upload-submissions",
    response_model=BulkUploadSubmissionsResponse,
)
async def bulk_upload_submissions(
    assessment_id: int,
    files: List[UploadFile] = File(...),
    session: Session = Depends(get_session),
) -> BulkUploadSubmissionsResponse:
    assessment = session.get(Assessment, assessment_id)
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found")

    questions = session.exec(
        select(Question).where(Question.assessment_id == assessment_id).order_by(Question.id)
    ).all()
    if not questions:
        raise HTTPException(status_code=400, detail="Assessment has no questions")

    # V1 MVP: evaluate only descriptive questions. Still allow uploading for others as "skipped".
    descriptive_questions = [q for q in questions if q.answer_type == "descriptive"]
    if not descriptive_questions:
        raise HTTPException(status_code=400, detail="No descriptive questions found for this assessment")

    pdf_items = await _iter_pdf_items_from_upload(files)
    if not pdf_items:
        raise HTTPException(status_code=400, detail="No PDF content found in upload")

    submissions_created = 0
    answers_created = 0
    rows: List[BulkUploadFileRow] = []

    for filename, pdf_bytes in pdf_items:
        try:
            student_name, _q_index, question_id = _parse_bulk_filename(filename, questions)
            question_obj = next(q for q in questions if q.id == question_id)

            extracted = _extract_pdf_text(pdf_bytes)
            extracted_chars = len(extracted)

            if question_obj.answer_type != "descriptive":
                rows.append(
                    BulkUploadFileRow(
                        file_name=str(filename),
                        student_name=student_name,
                        question_id=int(question_id),
                        extracted_chars=extracted_chars,
                        status="skipped",
                        failure_reason=f"unsupported_answer_type:{question_obj.answer_type}",
                    )
                )
                continue

            # Upsert submission (by assessment + student_name).
            submission = session.exec(
                select(Submission).where(Submission.assessment_id == assessment_id).where(Submission.student_name == student_name)
            ).first()

            if not submission:
                submission = Submission(assessment_id=assessment_id, student_name=student_name)
                session.add(submission)
                session.commit()
                session.refresh(submission)
                submissions_created += 1

            # Replace answer for this question.
            existing_answers = session.exec(
                select(SubmissionAnswer).where(SubmissionAnswer.submission_id == submission.id).where(SubmissionAnswer.question_id == question_id)
            ).all()
            for a in existing_answers:
                session.delete(a)
            session.commit()

            session.add(
                SubmissionAnswer(
                    submission_id=int(submission.id or 0),
                    question_id=int(question_id),
                    answer_text=extracted or "",
                )
            )
            session.commit()
            answers_created += 1

            rows.append(
                BulkUploadFileRow(
                    file_name=str(filename),
                    student_name=student_name,
                    question_id=int(question_id),
                    extracted_chars=extracted_chars,
                    status="parsed",
                    failure_reason=None,
                )
            )
        except Exception as e:
            rows.append(
                BulkUploadFileRow(
                    file_name=str(filename),
                    student_name="unknown_student",
                    question_id=0,
                    extracted_chars=0,
                    status="failed",
                    failure_reason=str(e),
                )
            )

    return BulkUploadSubmissionsResponse(
        assessment_id=assessment_id,
        files_received=len(files),
        parsed_pdfs=len(pdf_items),
        submissions_created=submissions_created,
        answers_created=answers_created,
        rows=rows,
    )

