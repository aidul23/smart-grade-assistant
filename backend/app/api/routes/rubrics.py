from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db.session import get_session
from app.models.rubric import Rubric, RubricCriterion
from app.schemas.evaluations import RubricGenerateRequest, RubricGenerateResponse
from app.schemas.rubrics import RubricCreate, RubricCriterionRead, RubricRead
from app.services.agents.rubric_generation_agent import generate_structured_rubric

router = APIRouter()


def _read_rubric_with_criteria(session: Session, rubric: Rubric) -> RubricRead:
    criteria = session.exec(select(RubricCriterion).where(RubricCriterion.rubric_id == rubric.id)).all()
    return RubricRead(
        id=rubric.id or -1,
        title=rubric.title,
        description=rubric.description,
        status=rubric.status,
        criteria=[
            RubricCriterionRead(
                id=c.id or -1,
                rubric_id=c.rubric_id,
                key=c.key,
                name=c.name,
                max_marks=c.max_marks,
                description=c.description,
                keywords_expected=list(c.keywords_expected or []),
                partial_credit_rules=list(c.partial_credit_rules or []),
            )
            for c in criteria
        ],
    )


@router.post("", response_model=RubricRead)
def create_rubric(payload: RubricCreate, session: Session = Depends(get_session)) -> RubricRead:
    rubric = Rubric(title=payload.title, description=payload.description, status=payload.status)
    session.add(rubric)
    session.commit()
    session.refresh(rubric)

    for c in payload.criteria:
        session.add(
            RubricCriterion(
                rubric_id=rubric.id,  # type: ignore[arg-type]
                key=c.key,
                name=c.name,
                max_marks=c.max_marks,
                description=c.description,
                keywords_expected=list(c.keywords_expected),
                partial_credit_rules=list(c.partial_credit_rules),
            )
        )
    session.commit()

    session.refresh(rubric)
    return _read_rubric_with_criteria(session, rubric)


@router.get("", response_model=List[RubricRead])
def list_rubrics(session: Session = Depends(get_session)) -> List[RubricRead]:
    rubrics = session.exec(select(Rubric)).all()
    return [_read_rubric_with_criteria(session, r) for r in rubrics]


@router.post("/generate", response_model=RubricGenerateResponse)
def generate_rubric(payload: RubricGenerateRequest) -> RubricGenerateResponse:
    return generate_structured_rubric(
        question_text=payload.question_text,
        course_context=payload.course_context,
        topic=payload.topic,
        teacher_instruction=None,
        answer_type=payload.answer_type,
        max_criteria=payload.max_criteria,
    )


@router.post("/approve", response_model=RubricRead)
def approve_generated_rubric(payload: RubricCreate, session: Session = Depends(get_session)) -> RubricRead:
    # Instructor-approved rubric is persisted as a standard rubric.
    return create_rubric(payload, session)


@router.get("/{rubric_id}", response_model=RubricRead)
def get_rubric(rubric_id: int, session: Session = Depends(get_session)) -> RubricRead:
    rubric = session.get(Rubric, rubric_id)
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")
    return _read_rubric_with_criteria(session, rubric)


@router.put("/{rubric_id}", response_model=RubricRead)
def update_rubric(rubric_id: int, payload: RubricCreate, session: Session = Depends(get_session)) -> RubricRead:
    rubric = session.get(Rubric, rubric_id)
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")

    rubric.title = payload.title
    rubric.description = payload.description
    rubric.status = payload.status

    # Replace criteria for MVP simplicity.
    existing = session.exec(select(RubricCriterion).where(RubricCriterion.rubric_id == rubric_id)).all()
    for c in existing:
        session.delete(c)
    session.commit()

    for c in payload.criteria:
        session.add(
            RubricCriterion(
                rubric_id=rubric.id,  # type: ignore[arg-type]
                key=c.key,
                name=c.name,
                max_marks=c.max_marks,
                description=c.description,
                keywords_expected=list(c.keywords_expected),
                partial_credit_rules=list(c.partial_credit_rules),
            )
        )
    session.commit()
    session.refresh(rubric)
    return _read_rubric_with_criteria(session, rubric)


@router.delete("/{rubric_id}")
def delete_rubric(rubric_id: int, session: Session = Depends(get_session)) -> dict:
    rubric = session.get(Rubric, rubric_id)
    if not rubric:
        raise HTTPException(status_code=404, detail="Rubric not found")
    session.delete(rubric)
    session.commit()
    return {"deleted": rubric_id}

