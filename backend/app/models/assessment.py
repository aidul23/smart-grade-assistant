from __future__ import annotations

from typing import List, Optional

from sqlmodel import Field, SQLModel


class AssessmentBase(SQLModel):
    course_id: Optional[int] = Field(default=None, foreign_key="course.id")
    title: str
    description: Optional[str] = None


class Assessment(AssessmentBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    # Relationships intentionally omitted in MVP (we use explicit FK queries).

