from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional

from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel


class EvaluationBase(SQLModel):
    submission_id: int = Field(foreign_key="submission.id")
    question_id: int = Field(foreign_key="question.id")
    rubric_id: int = Field(foreign_key="rubric.id")

    evaluator_method: str

    detected_type: str

    confidence_score: float
    confidence_reason: str = ""
    confidence_detail: Dict = Field(default_factory=dict, sa_column=Column(JSON))
    needs_review: bool
    review_reason: str = ""
    review_category: str = "none"
    review_reasons: List[str] = Field(default_factory=list, sa_column=Column(JSON))

    total_score: int
    total_max_score: int

    feedback: str = ""
    structured_feedback: Dict = Field(default_factory=dict, sa_column=Column(JSON))
    critic_review: Dict = Field(default_factory=dict, sa_column=Column(JSON))
    routing_detail: Dict = Field(default_factory=dict, sa_column=Column(JSON))
    auto_insights: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    applied_memory_notes: List[str] = Field(default_factory=list, sa_column=Column(JSON))


class Evaluation(EvaluationBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    # Relationships intentionally omitted in MVP (explicit FK queries only).


class CriterionEvaluationBase(SQLModel):
    evaluation_id: int = Field(foreign_key="evaluation.id")
    rubric_criterion_id: int = Field(foreign_key="rubriccriterion.id")
    score: int
    max_score: int
    reasoning: str
    evidence: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    missing_concepts: List[str] = Field(default_factory=list, sa_column=Column(JSON))


class CriterionEvaluation(CriterionEvaluationBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    # Relationships intentionally omitted in MVP.


class MemoryNoteBase(SQLModel):
    evaluation_id: int = Field(foreign_key="evaluation.id")
    criterion_evaluation_id: Optional[int] = Field(default=None, foreign_key="criterionevaluation.id")
    memory_type: str  # e.g. "evidence" | "missing_concept" | "instructor_override"
    content: str
    course_context: Optional[str] = None
    topic: Optional[str] = None
    answer_type: Optional[str] = None
    criterion_key: Optional[str] = None
    keywords: List[str] = Field(default_factory=list, sa_column=Column(JSON))


class MemoryNote(MemoryNoteBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    # Relationships intentionally omitted in MVP.


class OverrideAuditBase(SQLModel):
    evaluation_id: int = Field(foreign_key="evaluation.id")
    criterion_evaluation_id: Optional[int] = Field(default=None, foreign_key="criterionevaluation.id")
    override_scope: str  # "criterion" | "total"
    original_marks: float
    new_marks: float
    override_reason: str


class OverrideAudit(OverrideAuditBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)

