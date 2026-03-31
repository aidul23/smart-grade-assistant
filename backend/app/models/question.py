from __future__ import annotations

from typing import List, Optional

from sqlmodel import Field, SQLModel


class QuestionBase(SQLModel):
    assessment_id: int = Field(foreign_key="assessment.id")
    rubric_id: int = Field(foreign_key="rubric.id")
    prompt: str
    answer_type: str  # e.g. "descriptive", "short_answer", ...
    total_marks: int
    course_context: Optional[str] = None
    topic: Optional[str] = None
    model_answer: Optional[str] = None


class Question(QuestionBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    # Relationships intentionally omitted in MVP (explicit FK queries only).

