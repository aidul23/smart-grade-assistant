from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db.session import get_session
from app.models.evaluation import CriterionEvaluation, OverrideAudit
from app.models.rubric import RubricCriterion
from app.schemas.evaluations import (
    BatchEvaluationResponse,
    DescriptiveEvaluateRequest,
    EvaluationResult,
    BatchEvaluationRow,
    OverrideAuditCreate,
    OverrideAuditRead,
)
from app.services.evaluations.descriptive_evaluation_service import (
    evaluate_descriptive_submission_answer,
    get_batch_results_for_assessment,
    get_evaluation_detail,
    run_batch_evaluation_for_assessment,
)

router = APIRouter()


@router.post("/descriptive", response_model=EvaluationResult)
def evaluate_descriptive(
    payload: DescriptiveEvaluateRequest,
    session: Session = Depends(get_session),
) -> EvaluationResult:
    try:
        return evaluate_descriptive_submission_answer(session, submission_answer_id=payload.submission_answer_id)
    except ValueError as e:
        msg = str(e)
        if "not_found" in msg:
            raise HTTPException(status_code=404, detail=msg)
        if msg == "unsupported_answer_type":
            raise HTTPException(status_code=400, detail="Question answer_type is not 'descriptive'")
        raise HTTPException(status_code=400, detail=msg)


@router.post("/assessment/{assessment_id}/batch", response_model=BatchEvaluationResponse)
def evaluate_assessment_batch(
    assessment_id: int,
    session: Session = Depends(get_session),
) -> BatchEvaluationResponse:
    try:
        return run_batch_evaluation_for_assessment(session, assessment_id=assessment_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/assessments/{assessment_id}/batch-evaluate", response_model=BatchEvaluationResponse)
def batch_evaluate_assessment(
    assessment_id: int,
    session: Session = Depends(get_session),
) -> BatchEvaluationResponse:
    return run_batch_evaluation_for_assessment(session, assessment_id=assessment_id)


@router.get("/assessments/{assessment_id}/batch-results", response_model=BatchEvaluationResponse)
def batch_results_assessment(
    assessment_id: int,
    session: Session = Depends(get_session),
) -> BatchEvaluationResponse:
    return get_batch_results_for_assessment(session, assessment_id=assessment_id)


@router.get("/{evaluation_id}", response_model=EvaluationResult)
def get_evaluation(
    evaluation_id: int,
    session: Session = Depends(get_session),
) -> EvaluationResult:
    try:
        return get_evaluation_detail(session, evaluation_id=evaluation_id)
    except ValueError as e:
        if str(e) == "evaluation_not_found":
            raise HTTPException(status_code=404, detail=str(e))
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/overrides", response_model=OverrideAuditRead)
def create_override_audit(
    payload: OverrideAuditCreate,
    session: Session = Depends(get_session),
) -> OverrideAuditRead:
    criterion_eval_id = payload.criterion_id
    if criterion_eval_id is None and payload.criterion_key:
        matched = session.exec(
            select(CriterionEvaluation)
            .join(RubricCriterion, RubricCriterion.id == CriterionEvaluation.rubric_criterion_id)
            .where(CriterionEvaluation.evaluation_id == payload.evaluation_id)
            .where(RubricCriterion.key == payload.criterion_key)
        ).first()
        if matched and matched.id is not None:
            criterion_eval_id = matched.id

    audit = OverrideAudit(
        evaluation_id=payload.evaluation_id,
        criterion_evaluation_id=criterion_eval_id,
        override_scope=payload.override_scope,
        original_marks=payload.original_marks,
        new_marks=payload.new_marks,
        override_reason=payload.override_reason,
    )
    session.add(audit)
    session.commit()
    session.refresh(audit)
    return OverrideAuditRead(
        id=audit.id or 0,
        evaluation_id=audit.evaluation_id,
        criterion_evaluation_id=audit.criterion_evaluation_id,
        override_scope=audit.override_scope,
        original_marks=audit.original_marks,
        new_marks=audit.new_marks,
        override_reason=audit.override_reason,
        created_at=audit.created_at.isoformat(),
    )


@router.get("/{evaluation_id}/overrides", response_model=list[OverrideAuditRead])
def list_override_audits(
    evaluation_id: int,
    session: Session = Depends(get_session),
) -> list[OverrideAuditRead]:
    audits = session.exec(select(OverrideAudit).where(OverrideAudit.evaluation_id == evaluation_id)).all()
    return [
        OverrideAuditRead(
            id=a.id or 0,
            evaluation_id=a.evaluation_id,
            criterion_evaluation_id=a.criterion_evaluation_id,
            override_scope=a.override_scope,
            original_marks=a.original_marks,
            new_marks=a.new_marks,
            override_reason=a.override_reason,
            created_at=a.created_at.isoformat(),
        )
        for a in audits
    ]

