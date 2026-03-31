from __future__ import annotations

from typing import List, Optional

from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel


class RubricBase(SQLModel):
    title: str
    description: Optional[str] = None
    status: str = "draft"  # draft | approved | instructor-edited


class Rubric(RubricBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    # Relationships intentionally omitted in MVP (explicit FK queries only).


class RubricCriterionBase(SQLModel):
    rubric_id: int = Field(foreign_key="rubric.id")
    key: str
    name: str
    max_marks: int
    description: Optional[str] = None
    keywords_expected: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    partial_credit_rules: List[str] = Field(default_factory=list, sa_column=Column(JSON))


class RubricCriterion(RubricCriterionBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    # Relationships intentionally omitted in MVP.

