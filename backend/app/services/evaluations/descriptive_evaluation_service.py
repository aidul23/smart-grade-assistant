from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional

from sqlmodel import Session, select

from app.models.batch_evaluation import SubmissionAnswerEvaluationStatus
from app.models.evaluation import CriterionEvaluation, Evaluation, MemoryNote, OverrideAudit
from app.models.knowledge import KnowledgeDocument
from app.models.question import Question
from app.models.rubric import Rubric, RubricCriterion
from app.models.submission import Submission, SubmissionAnswer
from app.schemas.evaluations import (
    BatchEvaluationResponse,
    BatchEvaluationRow,
    CriticReview,
    ConfidenceDetail,
    CriterionScore,
    EvaluationResult,
    OverrideAuditRead,
    RoutingDetail,
    StructuredFeedback,
)
from app.services.agents.descriptive_evaluation_agent import (
    DescriptiveEvaluationAgent,
    RubricCriterionInput,
)


def _to_student_id(submission: Submission) -> str:
    # Frontend uses `studentId` as a stable string identifier; in this MVP we use submission id.
    return str(submission.id) if submission.id is not None else ""


def _keywords_from_answer(answer_text: str) -> List[str]:
    words = [w.strip(".,:;!?()[]{}\"'").lower() for w in answer_text.split()]
    words = [w for w in words if len(w) >= 5]
    uniq: List[str] = []
    seen = set()
    for w in words:
        if w in seen:
            continue
        seen.add(w)
        uniq.append(w)
    return uniq[:25]


def _retrieve_relevant_memory_notes(
    session: Session,
    *,
    course_context: Optional[str],
    topic: Optional[str],
    answer_type: str,
    answer_text: str,
    criterion_keywords: List[str],
) -> List[MemoryNote]:
    notes = session.exec(select(MemoryNote).where(MemoryNote.answer_type == answer_type)).all()
    answer_keywords = set(_keywords_from_answer(answer_text))
    expected_keywords = {k.lower() for k in criterion_keywords if k}
    selected: List[MemoryNote] = []
    for n in notes:
        score = 0
        if course_context and n.course_context and n.course_context.lower() in course_context.lower():
            score += 2
        if topic and n.topic and n.topic.lower() in topic.lower():
            score += 2
        if n.keywords:
            note_keywords = {k.lower() for k in n.keywords}
            overlap = answer_keywords.intersection(note_keywords)
            score += min(3, len(overlap))
            if expected_keywords:
                expected_overlap = expected_keywords.intersection(note_keywords)
                score += min(2, len(expected_overlap))
        if n.criterion_key and n.criterion_key.lower() in expected_keywords:
            score += 1
        if score >= 2:
            selected.append(n)
    return selected[:6]


def _retrieve_relevant_knowledge_chunks(
    session: Session,
    *,
    assessment_id: int,
    question_id: int,
    rubric_id: int,
    question_prompt: str,
    course_context: Optional[str],
    topic: Optional[str],
    answer_text: str,
    criterion_keywords: List[str],
) -> List[str]:
    docs = session.exec(
        select(KnowledgeDocument).where(
            (KnowledgeDocument.question_id == question_id)
            | (KnowledgeDocument.rubric_id == rubric_id)
            | (KnowledgeDocument.assessment_id == assessment_id)
        )
    ).all()
    if not docs:
        return []

    query_terms = set(_keywords_from_answer(answer_text))
    query_terms.update(_keywords_from_answer(question_prompt))
    if course_context:
        query_terms.update(_keywords_from_answer(course_context))
    if topic:
        query_terms.update(_keywords_from_answer(topic))
    query_terms.update({k.lower() for k in criterion_keywords if k})
    if not query_terms:
        return []

    scored: List[tuple[int, str, str]] = []
    for d in docs:
        for ch in (d.chunks or []):
            ch_words = set(_keywords_from_answer(ch))
            overlap = len(query_terms.intersection(ch_words))
            if overlap <= 0:
                continue
            scored.append((overlap, d.source_name, ch))

    scored.sort(key=lambda x: x[0], reverse=True)
    result: List[str] = []
    for _, src, chunk in scored[:4]:
        snippet = chunk[:220].strip()
        result.append(f"[RAG:{src}] {snippet}")
    return result


def _derive_review_flags(
    *,
    confidence_score: float,
    critic_inconsistency_flags: List[str],
    rubric_status: str,
    answer_text: str,
    total_score: int,
    total_max_score: int,
    evidence_count: int,
    criteria_count: int,
    total_marks: int,
) -> tuple[bool, List[str], str]:
    reasons: List[str] = []
    categories: List[str] = []

    if confidence_score < 0.70:
        reasons.append(f"Low confidence score ({confidence_score:.2f}) is below 0.70.")
        categories.append("low_confidence")

    critic_flags = [f for f in critic_inconsistency_flags if "no inconsistencies" not in f.lower()]
    if critic_flags:
        reasons.append("Critic detected inconsistency flags that require manual verification.")
        categories.append("critic_inconsistency")

    if (rubric_status or "").lower() != "approved":
        reasons.append("Rubric is not approved yet; instructor validation is required.")
        categories.append("rubric_unapproved")

    answer_len = len(answer_text.strip())
    min_len = 220 if total_marks >= 10 else 140 if total_marks >= 6 else 90
    if answer_len < min_len:
        reasons.append(f"Answer is too short for expected descriptive complexity ({answer_len} chars < {min_len}).")
        categories.append("answer_too_short")

    score_ratio = (float(total_score) / float(total_max_score)) if total_max_score > 0 else 0.0
    weak_evidence = evidence_count < max(1, criteria_count)
    if score_ratio >= 0.80 and weak_evidence:
        reasons.append("High score assigned with weak criterion evidence coverage.")
        categories.append("high_score_weak_evidence")

    needs_review = len(reasons) > 0
    if len(categories) == 0:
        review_category = "none"
    elif len(categories) == 1:
        review_category = categories[0]
    else:
        review_category = "multi_factor"
    return needs_review, reasons, review_category


def _read_override_history(session: Session, evaluation_id: int) -> List[OverrideAuditRead]:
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


def _overridden_from_audits(overrides: List[OverrideAuditRead]) -> bool:
    return len(overrides) > 0


def get_evaluation_detail(session: Session, *, evaluation_id: int) -> EvaluationResult:
    evaluation = session.get(Evaluation, evaluation_id)
    if not evaluation:
        raise ValueError("evaluation_not_found")

    submission = session.exec(select(Submission).where(Submission.id == evaluation.submission_id)).first()
    if not submission:
        raise ValueError("submission_not_found")

    criterion_evals = session.exec(
        select(CriterionEvaluation).where(CriterionEvaluation.evaluation_id == evaluation_id)
    ).all()

    overrides = _read_override_history(session, evaluation_id)
    overridden_criterion_map: Dict[int, float] = {}
    total_override: Optional[float] = None
    for aud in overrides:
        if aud.override_scope == "criterion" and aud.criterion_evaluation_id is not None:
            overridden_criterion_map[aud.criterion_evaluation_id] = aud.new_marks
        if aud.override_scope == "total":
            total_override = aud.new_marks

    criterion_scores: List[CriterionScore] = []
    for ce in criterion_evals:
        rub = session.get(RubricCriterion, ce.rubric_criterion_id)
        if not rub:
            continue
        new_score = overridden_criterion_map.get(ce.id or -1)
        overridden = new_score is not None
        criterion_scores.append(
            CriterionScore(
                criterionId=rub.key,
                criterionName=rub.name,
                maxMarks=ce.max_score,
                score=ce.score,
                reasoning=ce.reasoning,
                evidence=list(ce.evidence),
                missingConcepts=list(ce.missing_concepts),
                overridden=overridden,
                overriddenScore=int(new_score) if overridden else None,
            )
        )

    computed_total = sum(
        (cs.overridden and cs.overriddenScore is not None) and cs.overriddenScore or cs.score
        for cs in criterion_scores
    )

    final_total = int(total_override) if total_override is not None else int(computed_total)

    conf_detail = evaluation.confidence_detail or {}
    conf_score = conf_detail.get("score", evaluation.confidence_score)
    conf_reasons = conf_detail.get("reasons", [])

    structured = evaluation.structured_feedback or {}
    critic = evaluation.critic_review or {}
    routing = evaluation.routing_detail or {}

    return EvaluationResult(
        studentId=str(evaluation.submission_id),
        studentName=submission.student_name or "",
        questionId=str(evaluation.question_id),
        detectedType=evaluation.detected_type,
        criterionScores=criterion_scores,
        totalScore=final_total,
        totalMaxScore=int(evaluation.total_max_score),
        confidenceScore=float(evaluation.confidence_score),
        confidenceReason=evaluation.confidence_reason,
        confidenceDetail=ConfidenceDetail(
            score=float(conf_score),
            reasons=list(conf_reasons),
        ),
        needsReview=bool(evaluation.needs_review),
        reviewReason=evaluation.review_reason,
        reviewCategory=evaluation.review_category or "none",
        reviewReasons=list(evaluation.review_reasons or []),
        feedback=evaluation.feedback or "",
        structuredFeedback=StructuredFeedback(
            strengths=list(structured.get("strengths", [])),
            weaknesses=list(structured.get("weaknesses", [])),
            suggestions=list(structured.get("suggestions", [])),
        ),
        criticReview=CriticReview(
            fairnessComments=list(critic.get("fairnessComments", [])),
            inconsistencyFlags=list(critic.get("inconsistencyFlags", [])),
            suggestions=list(critic.get("suggestions", [])),
        ),
        routingDetail=RoutingDetail(
            detectedType=str(routing.get("detectedType", "")),
            confidence=str(routing.get("confidence", "Medium")) if routing else "Medium",
            reasoning=str(routing.get("reasoning", "")) if routing else "",
        ),
        autoInsights=list(evaluation.auto_insights or []),
        appliedMemoryNotes=list(evaluation.applied_memory_notes or []),
        overridden=_overridden_from_audits(overrides),
        evaluationId=evaluation.id,
        overrideHistory=overrides,
    )


def evaluate_descriptive_submission_answer(
    session: Session,
    *,
    submission_answer_id: int,
) -> EvaluationResult:
    answer = session.exec(select(SubmissionAnswer).where(SubmissionAnswer.id == submission_answer_id)).first()
    if not answer:
        raise ValueError("submission_answer_not_found")

    question = session.exec(select(Question).where(Question.id == answer.question_id)).first()
    if not question:
        raise ValueError("question_not_found")

    if question.answer_type != "descriptive":
        raise ValueError("unsupported_answer_type")

    rubric = session.exec(select(Rubric).where(Rubric.id == question.rubric_id)).first()
    if not rubric:
        raise ValueError("rubric_not_found")

    submission = session.exec(select(Submission).where(Submission.id == answer.submission_id)).first()
    if not submission:
        raise ValueError("submission_not_found")

    criteria = session.exec(select(RubricCriterion).where(RubricCriterion.rubric_id == rubric.id)).all()
    if not criteria:
        raise ValueError("rubric_criteria_not_found")

    criterion_by_key: Dict[str, RubricCriterion] = {c.key: c for c in criteria}

    rubric_inputs: List[RubricCriterionInput] = [
        RubricCriterionInput(
            key=c.key,
            name=c.name,
            max_marks=c.max_marks,
            description=c.description,
        )
        for c in criteria
    ]

    agent = DescriptiveEvaluationAgent()
    agent_output = agent.evaluate(
        question_prompt=question.prompt,
        rubric_criteria=rubric_inputs,
        answer_text=answer.answer_text,
        total_max_score=question.total_marks,
    )

    criterion_keywords = [kw for c in criteria for kw in (c.keywords_expected or [])]
    applied_memory = _retrieve_relevant_memory_notes(
        session,
        course_context=question.course_context,
        topic=question.topic,
        answer_type=question.answer_type,
        answer_text=answer.answer_text,
        criterion_keywords=criterion_keywords,
    )
    applied_memory_texts = [n.content for n in applied_memory]
    applied_rag_snippets = _retrieve_relevant_knowledge_chunks(
        session,
        assessment_id=question.assessment_id,
        question_id=question.id or 0,
        rubric_id=question.rubric_id,
        question_prompt=question.prompt,
        course_context=question.course_context,
        topic=question.topic,
        answer_text=answer.answer_text,
        criterion_keywords=criterion_keywords,
    )
    applied_memory_texts = (applied_memory_texts + applied_rag_snippets)[:8]

    confidence_reason = agent_output.confidenceDetail.reasons[0] if agent_output.confidenceDetail.reasons else "Heuristic confidence estimate."
    total_evidence_count = sum(len(s.evidence) for s in agent_output.criterionScores)
    needs_review, review_reasons, review_category = _derive_review_flags(
        confidence_score=float(agent_output.confidenceScore),
        critic_inconsistency_flags=list(agent_output.criticReview.inconsistencyFlags),
        rubric_status=rubric.status or "draft",
        answer_text=answer.answer_text,
        total_score=int(agent_output.totalScore),
        total_max_score=int(agent_output.totalMaxScore),
        evidence_count=total_evidence_count,
        criteria_count=len(criteria),
        total_marks=int(question.total_marks),
    )
    review_reason = review_reasons[0] if review_reasons else "No manual review required."

    # Persist evaluation results.
    evaluation = Evaluation(
        submission_id=answer.submission_id,
        question_id=answer.question_id,
        rubric_id=question.rubric_id,
        evaluator_method="descriptive_heuristic",
        detected_type="descriptive",
        confidence_score=agent_output.confidenceScore,
        confidence_reason=confidence_reason,
        confidence_detail={
            "score": agent_output.confidenceDetail.score,
            "reasons": list(agent_output.confidenceDetail.reasons),
        },
        needs_review=needs_review,
        review_reason=review_reason,
        review_category=review_category,
        review_reasons=review_reasons,
        total_score=agent_output.totalScore,
        total_max_score=agent_output.totalMaxScore,
        feedback=agent_output.feedback,
        structured_feedback={
            "strengths": list(agent_output.structuredFeedback.strengths),
            "weaknesses": list(agent_output.structuredFeedback.weaknesses),
            "suggestions": list(agent_output.structuredFeedback.suggestions),
        },
        critic_review={
            "fairnessComments": list(agent_output.criticReview.fairnessComments),
            "inconsistencyFlags": list(agent_output.criticReview.inconsistencyFlags),
            "suggestions": list(agent_output.criticReview.suggestions),
        },
        routing_detail={
            "detectedType": agent_output.routingDetail.detectedType,
            "confidence": agent_output.routingDetail.confidence,
            "reasoning": agent_output.routingDetail.reasoning,
        },
        auto_insights=list(agent_output.autoInsights),
        applied_memory_notes=applied_memory_texts,
    )
    session.add(evaluation)
    session.commit()
    session.refresh(evaluation)

    criterion_evals: Dict[str, CriterionEvaluation] = {}
    for cscore in agent_output.criterionScores:
        c = criterion_by_key.get(cscore.criterionId)
        if not c:
            continue
        ce = CriterionEvaluation(
            evaluation_id=evaluation.id,  # type: ignore[arg-type]
            rubric_criterion_id=c.id,  # type: ignore[arg-type]
            score=cscore.score,
            max_score=cscore.maxMarks,
            reasoning=cscore.reasoning,
            evidence=cscore.evidence,
            missing_concepts=cscore.missingConcepts,
        )
        session.add(ce)
        session.flush()  # so we get ce.id if needed for MemoryNote.
        criterion_evals[cscore.criterionId] = ce

    session.commit()

    # Memory notes: store evidence and missing concepts per criterion.
    mem_notes: List[MemoryNote] = []
    for cscore in agent_output.criterionScores:
        ce = criterion_evals.get(cscore.criterionId)
        if not ce or ce.id is None:
            continue

        if len(cscore.evidence) > 0:
            mem_notes.append(
                MemoryNote(
                    evaluation_id=evaluation.id,  # type: ignore[arg-type]
                    criterion_evaluation_id=ce.id,
                    memory_type="evidence",
                    content=cscore.evidence[0][:2000],
                    course_context=question.course_context,
                    topic=question.topic,
                    answer_type=question.answer_type,
                    criterion_key=cscore.criterionId,
                    keywords=_keywords_from_answer(cscore.evidence[0]),
                )
            )

        if len(cscore.missingConcepts) > 0:
            mem_notes.append(
                MemoryNote(
                    evaluation_id=evaluation.id,  # type: ignore[arg-type]
                    criterion_evaluation_id=ce.id,
                    memory_type="missing_concept",
                    content=", ".join(cscore.missingConcepts)[:2000],
                    course_context=question.course_context,
                    topic=question.topic,
                    answer_type=question.answer_type,
                    criterion_key=cscore.criterionId,
                    keywords=[m.lower() for m in cscore.missingConcepts][:10],
                )
            )

    if evaluation.needs_review:
        mem_notes.append(
            MemoryNote(
                evaluation_id=evaluation.id,  # type: ignore[arg-type]
                criterion_evaluation_id=None,
                memory_type="instructor_review",
                content="; ".join(review_reasons)[:2000],
                course_context=question.course_context,
                topic=question.topic,
                answer_type=question.answer_type,
                criterion_key=None,
                keywords=[r.lower() for r in review_reasons][:10],
            )
        )

    if mem_notes:
        session.add_all(mem_notes)
        session.commit()

    # Build API response matching the existing frontend schema.
    criterion_scores: List[CriterionScore] = [
        CriterionScore(
            criterionId=s.criterionId,
            criterionName=s.criterionName,
            maxMarks=s.maxMarks,
            score=s.score,
            reasoning=s.reasoning,
            evidence=list(s.evidence),
            missingConcepts=list(s.missingConcepts),
        )
        for s in agent_output.criterionScores
    ]

    override_history = _read_override_history(session, evaluation.id or 0)

    response = EvaluationResult(
        studentId=_to_student_id(submission),
        studentName=submission.student_name or "",
        questionId=str(question.id),
        detectedType="descriptive",
        criterionScores=criterion_scores,
        totalScore=agent_output.totalScore,
        totalMaxScore=agent_output.totalMaxScore,
        confidenceScore=agent_output.confidenceScore,
        confidenceReason=confidence_reason,
        confidenceDetail=ConfidenceDetail(
            score=agent_output.confidenceDetail.score,
            reasons=list(agent_output.confidenceDetail.reasons),
        ),
        needsReview=needs_review,
        reviewReason=review_reason,
        reviewCategory=review_category,
        reviewReasons=review_reasons,
        feedback=agent_output.feedback,
        structuredFeedback=StructuredFeedback(
            strengths=list(agent_output.structuredFeedback.strengths),
            weaknesses=list(agent_output.structuredFeedback.weaknesses),
            suggestions=list(agent_output.structuredFeedback.suggestions),
        ),
        criticReview=CriticReview(
            fairnessComments=list(agent_output.criticReview.fairnessComments),
            inconsistencyFlags=list(agent_output.criticReview.inconsistencyFlags),
            suggestions=list(agent_output.criticReview.suggestions),
        ),
        routingDetail=RoutingDetail(
            detectedType=agent_output.routingDetail.detectedType,
            confidence=agent_output.routingDetail.confidence,  # "High" | "Medium" | "Low"
            reasoning=agent_output.routingDetail.reasoning,
        ),
        autoInsights=agent_output.autoInsights,
        appliedMemoryNotes=applied_memory_texts,
        overridden=len(override_history) > 0,
        evaluationId=evaluation.id,
        overrideHistory=override_history,
    )

    return response


def evaluate_all_submissions_for_assessment(
    session: Session,
    *,
    assessment_id: int,
) -> BatchEvaluationResponse:
    answers = session.exec(
        select(SubmissionAnswer, Submission, Question)
        .join(Submission, Submission.id == SubmissionAnswer.submission_id)
        .join(Question, Question.id == SubmissionAnswer.question_id)
        .where(Submission.assessment_id == assessment_id)
        .where(Question.answer_type == "descriptive")
    ).all()

    rows: List[BatchEvaluationRow] = []
    for answer, submission, _question in answers:
        result = evaluate_descriptive_submission_answer(session, submission_answer_id=answer.id or 0)
        rows.append(
            BatchEvaluationRow(
                evaluationId=result.evaluationId or 0,
                submissionId=submission.id or 0,
                submissionAnswerId=answer.id or 0,
                studentName=submission.student_name or "",
                score=result.totalScore,
                maxScore=result.totalMaxScore,
                confidence=result.confidenceScore,
                needsReview=result.needsReview,
                reviewCategory=result.reviewCategory,
                overridden=result.overridden,
            )
        )
    return BatchEvaluationResponse(assessmentId=assessment_id, rows=rows)


def run_batch_evaluation_for_assessment(
    session: Session,
    *,
    assessment_id: int,
) -> BatchEvaluationResponse:
    submission_answers = session.exec(
        select(SubmissionAnswer, Submission, Question)
        .where(Submission.assessment_id == assessment_id)
        .where(SubmissionAnswer.submission_id == Submission.id)
        .where(SubmissionAnswer.question_id == Question.id)
    ).all()

    # Clear previous status rows for this assessment.
    existing = session.exec(
        select(SubmissionAnswerEvaluationStatus).where(SubmissionAnswerEvaluationStatus.assessment_id == assessment_id)
    ).all()
    for e in existing:
        session.delete(e)
    session.commit()

    status_rows: List[SubmissionAnswerEvaluationStatus] = []
    # Create pending rows first.
    for ans, sub, _q in submission_answers:
        row = SubmissionAnswerEvaluationStatus(
            assessment_id=assessment_id,
            submission_id=ans.submission_id,
            submission_answer_id=ans.id or 0,
            student_name=sub.student_name or "",
            status="pending",
        )
        session.add(row)
        session.flush()
        status_rows.append(row)
    session.commit()

    # Evaluate each submission-answer independently.
    for row, (ans, sub, q) in zip(status_rows, submission_answers):
        try:
            if q.answer_type != "descriptive":
                raise ValueError("unsupported_answer_type")

            eval_result = evaluate_descriptive_submission_answer(session, submission_answer_id=ans.id or 0)
            row.status = "completed"
            row.evaluation_id = eval_result.evaluationId
            row.score = float(eval_result.totalScore)
            row.max_score = float(eval_result.totalMaxScore)
            row.confidence = float(eval_result.confidenceScore)
            row.needs_review = bool(eval_result.needsReview)
            row.review_category = eval_result.reviewCategory
            row.failure_reason = None
            row.evaluated_at = datetime.utcnow()
            row.updated_at = datetime.utcnow()
            session.add(row)
            session.commit()
        except Exception as e:
            row.status = "failed"
            row.evaluation_id = None
            row.score = None
            row.max_score = None
            row.confidence = None
            row.needs_review = None
            row.review_category = None
            row.failure_reason = str(e)
            row.evaluated_at = datetime.utcnow()
            row.updated_at = datetime.utcnow()
            session.add(row)
            session.commit()

    return get_batch_results_for_assessment(session, assessment_id=assessment_id)


def get_batch_results_for_assessment(
    session: Session,
    *,
    assessment_id: int,
) -> BatchEvaluationResponse:
    status_rows = session.exec(
        select(SubmissionAnswerEvaluationStatus).where(SubmissionAnswerEvaluationStatus.assessment_id == assessment_id)
    ).all()

    rows: List[BatchEvaluationRow] = []
    for row in status_rows:
        overridden = False
        if row.evaluation_id is not None:
            overrides = session.exec(select(OverrideAudit).where(OverrideAudit.evaluation_id == row.evaluation_id)).all()
            overridden = len(overrides) > 0

        rows.append(
            BatchEvaluationRow(
                evaluationId=row.evaluation_id,
                submissionId=row.submission_id,
                submissionAnswerId=row.submission_answer_id,
                studentName=row.student_name,
                score=row.score,
                maxScore=row.max_score,
                confidence=row.confidence,
                needsReview=row.needs_review,
                reviewCategory=row.review_category,
                overridden=overridden,
                status=row.status,  # type: ignore[arg-type]
                evaluatedAt=row.evaluated_at.isoformat() if row.evaluated_at else None,
                failureReason=row.failure_reason,
            )
        )

    return BatchEvaluationResponse(assessmentId=assessment_id, rows=rows)

