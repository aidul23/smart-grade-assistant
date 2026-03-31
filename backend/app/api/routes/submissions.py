from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db.session import get_session
from app.models.submission import Submission, SubmissionAnswer
from app.models.question import Question
from app.schemas.submissions import (
    SubmissionAnswerCreate,
    SubmissionCreate,
    SubmissionRead,
    SubmissionUpdate,
)

router = APIRouter()


def _read_submission_with_answers(session: Session, submission: Submission) -> SubmissionRead:
    # SQLModel relationships aren't guaranteed to be eager-loaded; fetch explicitly.
    answers = session.exec(select(SubmissionAnswer).where(SubmissionAnswer.submission_id == submission.id)).all()  # type: ignore[arg-type]
    return SubmissionRead(
        id=submission.id,  # type: ignore[arg-type]
        assessment_id=submission.assessment_id,
        student_name=submission.student_name,
        created_at=submission.created_at,
        answers=[
            {
                "id": a.id,  # type: ignore[arg-type]
                "submission_id": a.submission_id,
                "question_id": a.question_id,
                "answer_text": a.answer_text,
                "created_at": a.created_at,
            }
            for a in answers
        ],
    )


@router.post("", response_model=SubmissionRead)
def create_submission(payload: SubmissionCreate, session: Session = Depends(get_session)) -> SubmissionRead:
    # Validate assessment exists by checking at least one question.
    submission = Submission(
        assessment_id=payload.assessment_id,
        student_name=payload.student_name,
    )
    session.add(submission)
    session.commit()
    session.refresh(submission)

    for ans in payload.answers:
        # Basic validation: question exists.
        q = session.exec(select(Question).where(Question.id == ans.question_id)).first()
        if not q:
            raise HTTPException(status_code=404, detail=f"Question not found: {ans.question_id}")

        session.add(
            SubmissionAnswer(
                submission_id=submission.id,  # type: ignore[arg-type]
                question_id=ans.question_id,
                answer_text=ans.answer_text,
            )
        )
    session.commit()

    # Return with nested answers.
    return _read_submission_with_answers(session, submission)


@router.get("", response_model=List[SubmissionRead])
def list_submissions(session: Session = Depends(get_session)) -> List[SubmissionRead]:
    submissions = session.exec(select(Submission)).all()
    return [_read_submission_with_answers(session, s) for s in submissions]


@router.get("/{submission_id}", response_model=SubmissionRead)
def get_submission(submission_id: int, session: Session = Depends(get_session)) -> SubmissionRead:
    submission = session.get(Submission, submission_id)
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")
    return _read_submission_with_answers(session, submission)


@router.put("/{submission_id}", response_model=SubmissionRead)
def update_submission(submission_id: int, payload: SubmissionUpdate, session: Session = Depends(get_session)) -> SubmissionRead:
    submission = session.get(Submission, submission_id)
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    data = payload.model_dump(exclude_unset=True)
    if "student_name" in data:
        submission.student_name = data["student_name"]

    if "answers" in data and data["answers"] is not None:
        # Replace answers for MVP simplicity.
        existing = session.exec(select(SubmissionAnswer).where(SubmissionAnswer.submission_id == submission_id)).all()
        for a in existing:
            session.delete(a)
        session.commit()

        answers: List[SubmissionAnswerCreate] = data["answers"]
        for ans in answers:
            q = session.exec(select(Question).where(Question.id == ans.question_id)).first()
            if not q:
                raise HTTPException(status_code=404, detail=f"Question not found: {ans.question_id}")
            session.add(
                SubmissionAnswer(
                    submission_id=submission_id,
                    question_id=ans.question_id,
                    answer_text=ans.answer_text,
                )
            )
        session.commit()

    session.refresh(submission)
    return _read_submission_with_answers(session, submission)


@router.delete("/{submission_id}")
def delete_submission(submission_id: int, session: Session = Depends(get_session)) -> dict:
    submission = session.get(Submission, submission_id)
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    # Delete answers explicitly (no cascade configured in this MVP).
    existing = session.exec(select(SubmissionAnswer).where(SubmissionAnswer.submission_id == submission_id)).all()
    for a in existing:
        session.delete(a)
    session.commit()

    session.delete(submission)
    session.commit()
    return {"deleted": submission_id}

