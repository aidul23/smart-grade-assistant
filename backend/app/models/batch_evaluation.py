from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel


class SubmissionAnswerEvaluationStatusBase(SQLModel):
    assessment_id: int = Field(foreign_key="assessment.id")
    submission_id: int = Field(foreign_key="submission.id")
    submission_answer_id: int = Field(foreign_key="submissionanswer.id")
    student_name: str

    status: str  # "pending" | "completed" | "failed"

    evaluation_id: Optional[int] = Field(default=None, foreign_key="evaluation.id")

    score: Optional[float] = None
    max_score: Optional[float] = None
    confidence: Optional[float] = None
    needs_review: Optional[bool] = None
    review_category: Optional[str] = None

    evaluated_at: Optional[datetime] = None
    failure_reason: Optional[str] = None


class SubmissionAnswerEvaluationStatus(SubmissionAnswerEvaluationStatusBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

