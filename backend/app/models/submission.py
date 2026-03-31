from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from sqlmodel import Field, SQLModel


class SubmissionBase(SQLModel):
    assessment_id: int = Field(foreign_key="assessment.id")
    student_name: Optional[str] = None


class Submission(SubmissionBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    # Relationships intentionally omitted in MVP (explicit FK queries only).


class SubmissionAnswerBase(SQLModel):
    submission_id: int = Field(foreign_key="submission.id")
    question_id: int = Field(foreign_key="question.id")
    answer_text: str


class SubmissionAnswer(SubmissionAnswerBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    # Relationships intentionally omitted in MVP.

