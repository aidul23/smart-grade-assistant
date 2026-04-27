from __future__ import annotations

import json
import re
from typing import List, Tuple

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlmodel import Session, select

from app.core.config import get_settings
from app.db.session import get_session
from app.models.knowledge import KnowledgeDocument
from app.models.question import Question
from app.models.rubric import Rubric, RubricCriterion
from app.schemas.knowledge import KnowledgeDocumentRead
from app.schemas.questions import (
    GeneratedRubricDraft,
    QuestionApproveRubricRequest,
    QuestionCreate,
    QuestionGenerateRubricRequest,
    ParseQuestionDocumentResponse,
    ParsedQuestionItem,
    QuestionRead,
    QuestionUpdate,
    RubricCriterionDraft,
)
from app.services.agents.rubric_generation_agent import generate_structured_rubric
from app.services.knowledge_service import build_chunks, extract_keywords, extract_text_from_upload

router = APIRouter()


def _extract_marks_from_text(line: str) -> int | None:
    patterns = [
        r"\((\d{1,3})\s*(?:marks?|m)\)",
        r"\[(\d{1,3})\s*(?:marks?|m)?\]",
        r"\b(\d{1,3})\s*(?:marks?|m)\b",
    ]
    for pattern in patterns:
        match = re.search(pattern, line, re.IGNORECASE)
        if match:
            try:
                marks = int(match.group(1))
                if 0 < marks <= 200:
                    return marks
            except Exception:
                continue
    return None


def _deterministic_parse_questions(text: str, question_type: str = "descriptive") -> List[Tuple[str, int | None]]:
    """
    Strict test pattern for reliable extraction:
      - Each question must start with: Q<number>:
      - Example:
          Q1: Explain overfitting.
          Q2: List two mitigation techniques.
    """
    raw_lines = [ln.rstrip() for ln in text.splitlines() if ln.strip()]
    if not raw_lines:
        return []

    questions: List[Tuple[str, int | None]] = []
    current: List[str] = []
    current_marks: int | None = None
    if question_type == "coding":
        marker_re = re.compile(r"^\s*(?:Q|Question|Problem)\s*\d+\s*[:.)-]\s*", re.IGNORECASE)
    else:
        marker_re = re.compile(r"^\s*(?:Q|Question)\s*\d+\s*[:.)-]\s*", re.IGNORECASE)

    for line in raw_lines:
        if marker_re.match(line):
            if current:
                questions.append((" ".join(current).strip(), current_marks))
            current = [line.strip()]
            current_marks = _extract_marks_from_text(line)
        elif current:
            current.append(line.strip())
            if current_marks is None:
                current_marks = _extract_marks_from_text(line)

    if current:
        questions.append((" ".join(current).strip(), current_marks))

    return questions[:20]


def _llm_parse_questions(text: str, question_type: str = "descriptive") -> List[Tuple[str, int | None]] | None:
    settings = get_settings()
    if not settings.openai_api_key:
        return None
    try:
        from openai import OpenAI
    except Exception:
        return None

    client = OpenAI(api_key=settings.openai_api_key)
    try:
        completion = client.chat.completions.create(
            model=settings.openai_model,
            temperature=0.1,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"Extract exam questions from text for question_type='{question_type}'. "
                        "Each question item can optionally include marks. "
                        "Return JSON with key 'questions' as array of objects like "
                        "{'text': '...', 'marks': 10}. "
                        "If marks are unclear, set marks to null. "
                        "For coding, keep problem statements, constraints, and input/output requirements in question text."
                    ),
                },
                {
                    "role": "user",
                    "content": f"Extract questions from this document text:\n\n{text[:12000]}",
                },
            ],
        )
        content = completion.choices[0].message.content or ""
        payload = json.loads(content)
        values = payload.get("questions", [])
        if not isinstance(values, list):
            return None
        cleaned: List[Tuple[str, int | None]] = []
        for value in values:
            if isinstance(value, dict):
                text_val = str(value.get("text", "")).strip()
                marks_val = value.get("marks")
                marks: int | None = None
                if isinstance(marks_val, int) and 0 < marks_val <= 200:
                    marks = marks_val
                elif isinstance(marks_val, str) and marks_val.strip().isdigit():
                    parsed_marks = int(marks_val.strip())
                    if 0 < parsed_marks <= 200:
                        marks = parsed_marks
                if text_val:
                    cleaned.append((text_val, marks))
            else:
                text_val = str(value).strip()
                if text_val:
                    cleaned.append((text_val, _extract_marks_from_text(text_val)))
        return cleaned[:15] if cleaned else None
    except Exception:
        return None


def _merge_marks_from_deterministic(
    llm_items: List[Tuple[str, int | None]],
    deterministic_items: List[Tuple[str, int | None]],
) -> List[Tuple[str, int | None]]:
    merged: List[Tuple[str, int | None]] = []
    for i, (q_text, q_marks) in enumerate(llm_items):
        if q_marks is not None:
            merged.append((q_text, q_marks))
            continue

        fallback_marks: int | None = None
        if i < len(deterministic_items):
            fallback_marks = deterministic_items[i][1]

        if fallback_marks is None:
            fallback_marks = _extract_marks_from_text(q_text)

        merged.append((q_text, fallback_marks))
    return merged


@router.post("", response_model=QuestionRead)
def create_question(payload: QuestionCreate, session: Session = Depends(get_session)) -> QuestionRead:
    question = Question(**payload.model_dump())
    session.add(question)
    session.commit()
    session.refresh(question)
    return QuestionRead.model_validate(question)


@router.get("", response_model=List[QuestionRead])
def list_questions(session: Session = Depends(get_session)) -> List[QuestionRead]:
    questions = session.exec(select(Question)).all()
    return [QuestionRead.model_validate(q) for q in questions]


@router.get("/{question_id}", response_model=QuestionRead)
def get_question(question_id: int, session: Session = Depends(get_session)) -> QuestionRead:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    return QuestionRead.model_validate(question)


@router.put("/{question_id}", response_model=QuestionRead)
def update_question(question_id: int, payload: QuestionUpdate, session: Session = Depends(get_session)) -> QuestionRead:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(question, k, v)

    session.add(question)
    session.commit()
    session.refresh(question)
    return QuestionRead.model_validate(question)


@router.delete("/{question_id}")
def delete_question(question_id: int, session: Session = Depends(get_session)) -> dict:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    session.delete(question)
    session.commit()
    return {"deleted": question_id}


def _is_rubric_incomplete(session: Session, rubric_id: int) -> bool:
    criteria = session.exec(select(RubricCriterion).where(RubricCriterion.rubric_id == rubric_id)).all()
    if len(criteria) == 0:
        return True
    for c in criteria:
        if c.max_marks <= 0:
            return True
        if not c.description or len(c.description.strip()) == 0:
            return True
        if not c.keywords_expected or len(c.keywords_expected) == 0:
            return True
        if not c.partial_credit_rules or len(c.partial_credit_rules) == 0:
            return True
    return False


@router.post("/{question_id}/generate-rubric", response_model=GeneratedRubricDraft)
def generate_rubric_for_question(
    question_id: int,
    payload: QuestionGenerateRubricRequest,
    session: Session = Depends(get_session),
) -> GeneratedRubricDraft:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    rubric = session.get(Rubric, question.rubric_id)
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")

    parsed_combined = "\n\n".join([q.strip() for q in (payload.parsed_questions or []) if q.strip()])
    question_text = parsed_combined or payload.question_text or question.prompt
    course_context = payload.course_context if payload.course_context is not None else question.course_context
    total_marks = payload.total_marks if payload.total_marks is not None else question.total_marks
    teacher_instruction = payload.teacher_instruction

    need_generate = _is_rubric_incomplete(session, rubric.id or 0) or rubric.status != "approved"
    if not need_generate:
        criteria = session.exec(select(RubricCriterion).where(RubricCriterion.rubric_id == rubric.id)).all()
        return GeneratedRubricDraft(
            status=rubric.status,
            criteria=[
                RubricCriterionDraft(
                    name=c.name,
                    description=c.description or "",
                    max_marks=c.max_marks,
                    keywords_expected=list(c.keywords_expected or []),
                    partial_credit_rules=list(c.partial_credit_rules or []),
                )
                for c in criteria
            ],
        )

    generated = generate_structured_rubric(
        question_text=question_text,
        course_context=course_context,
        topic=question.topic,
        teacher_instruction=teacher_instruction,
        answer_type=question.answer_type,
        max_criteria=6,
    )

    # Fit generated max marks to question total marks deterministically.
    criteria = generated.criteria
    if len(criteria) > 0:
        current_sum = sum(c.max_marks for c in criteria)
        if current_sum != total_marks and total_marks > 0:
            scaled = [max(1, round((c.max_marks / max(1, current_sum)) * total_marks)) for c in criteria]
            # adjust rounding drift
            drift = total_marks - sum(scaled)
            scaled[0] += drift
            for c, m in zip(criteria, scaled):
                c.max_marks = max(1, m)

    return GeneratedRubricDraft(
        status="draft",
        criteria=[
            RubricCriterionDraft(
                name=c.name,
                description=c.description,
                max_marks=c.max_marks,
                keywords_expected=list(c.keywords_expected),
                partial_credit_rules=list(c.partial_credit_rules),
            )
            for c in criteria
        ],
    )


@router.put("/{question_id}/approve-rubric", response_model=GeneratedRubricDraft)
def approve_rubric_for_question(
    question_id: int,
    payload: QuestionApproveRubricRequest,
    session: Session = Depends(get_session),
) -> GeneratedRubricDraft:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    rubric = session.get(Rubric, question.rubric_id)
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")

    # Compare with existing to detect instructor edits.
    existing = session.exec(select(RubricCriterion).where(RubricCriterion.rubric_id == rubric.id)).all()
    existing_sig = [
        (c.name, c.description or "", c.max_marks, tuple(c.keywords_expected or []), tuple(c.partial_credit_rules or []))
        for c in existing
    ]
    new_sig = [
        (c.name, c.description, c.max_marks, tuple(c.keywords_expected), tuple(c.partial_credit_rules))
        for c in payload.criteria
    ]
    instructor_edited = existing_sig != new_sig

    # Replace criteria with approved version.
    for c in existing:
        session.delete(c)
    session.commit()

    for i, c in enumerate(payload.criteria, start=1):
        session.add(
            RubricCriterion(
                rubric_id=rubric.id,  # type: ignore[arg-type]
                key=f"c{i}",
                name=c.name,
                description=c.description,
                max_marks=c.max_marks,
                keywords_expected=list(c.keywords_expected),
                partial_credit_rules=list(c.partial_credit_rules),
            )
        )

    rubric.status = "instructor-edited" if instructor_edited else "approved"
    session.add(rubric)
    session.commit()

    return GeneratedRubricDraft(
        status=rubric.status,
        criteria=payload.criteria,
    )


@router.post("/{question_id}/knowledge-documents", response_model=KnowledgeDocumentRead)
async def upload_question_knowledge_document(
    question_id: int,
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
) -> KnowledgeDocumentRead:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    raw = await file.read()
    try:
        extracted_text, source_type = extract_text_from_upload(file.filename or "uploaded_file", raw)
    except ValueError as e:
        if str(e) == "unsupported_file_type":
            raise HTTPException(status_code=400, detail="Unsupported file type. Use txt/md/csv/json/pdf/docx.")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to read uploaded document.")

    if not extracted_text.strip():
        raise HTTPException(status_code=400, detail="Uploaded file has no readable text content.")

    chunks = build_chunks(extracted_text)
    keywords = extract_keywords(extracted_text)
    doc = KnowledgeDocument(
        assessment_id=question.assessment_id,
        question_id=question.id,
        rubric_id=question.rubric_id,
        source_name=file.filename or "uploaded_file",
        source_type=source_type,
        content=extracted_text[:120000],
        chunks=chunks,
        keywords=keywords,
    )
    session.add(doc)
    session.commit()
    session.refresh(doc)
    return KnowledgeDocumentRead(
        id=doc.id or 0,
        source_name=doc.source_name,
        source_type=doc.source_type,
        created_at=doc.created_at.isoformat(),
        chunk_count=len(doc.chunks or []),
    )


@router.get("/{question_id}/knowledge-documents", response_model=List[KnowledgeDocumentRead])
def list_question_knowledge_documents(
    question_id: int,
    session: Session = Depends(get_session),
) -> List[KnowledgeDocumentRead]:
    question = session.get(Question, question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")
    docs = session.exec(select(KnowledgeDocument).where(KnowledgeDocument.question_id == question_id)).all()
    return [
        KnowledgeDocumentRead(
            id=d.id or 0,
            source_name=d.source_name,
            source_type=d.source_type,
            created_at=d.created_at.isoformat(),
            chunk_count=len(d.chunks or []),
        )
        for d in docs
    ]


@router.post("/parse-document", response_model=ParseQuestionDocumentResponse)
async def parse_question_document(
    file: UploadFile = File(...),
    question_type: str = Form("descriptive"),
) -> ParseQuestionDocumentResponse:
    raw = await file.read()
    try:
        extracted_text, source_type = extract_text_from_upload(file.filename or "uploaded_file", raw)
    except ValueError as e:
        if str(e) == "unsupported_file_type":
            raise HTTPException(status_code=400, detail="Unsupported file type. Use txt/md/csv/json/pdf/docx.")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to read uploaded document.")

    if not extracted_text.strip():
        raise HTTPException(status_code=400, detail="Uploaded file has no readable text content.")

    normalized_type = (question_type or "descriptive").strip().lower()
    allowed_types = {"descriptive", "short_answer", "coding"}
    if normalized_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid question_type. Use descriptive, short_answer, or coding.")

    deterministic_parsed = _deterministic_parse_questions(extracted_text, question_type=normalized_type)
    llm_parsed = _llm_parse_questions(extracted_text, question_type=normalized_type)
    parsed = (
        _merge_marks_from_deterministic(llm_parsed, deterministic_parsed)
        if llm_parsed
        else deterministic_parsed
    )
    if not parsed:
        fallback_text = extracted_text.strip()[:1500]
        parsed = [(fallback_text, _extract_marks_from_text(fallback_text))]

    return ParseQuestionDocumentResponse(
        source_name=file.filename or "uploaded_file",
        source_type=source_type,
        status="completed",
        parsed_questions=[
            ParsedQuestionItem(index=i + 1, text=q_text, marks=q_marks)
            for i, (q_text, q_marks) in enumerate(parsed)
        ],
        extracted_preview=extracted_text[:1200],
    )

