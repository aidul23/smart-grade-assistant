from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel


class RubricCriterionCreate(BaseModel):
    key: str
    name: str
    max_marks: int
    description: Optional[str] = None
    keywords_expected: List[str] = []
    partial_credit_rules: List[str] = []


class RubricCriterionRead(BaseModel):
    id: int
    rubric_id: int
    key: str
    name: str
    max_marks: int
    description: Optional[str] = None
    keywords_expected: List[str] = []
    partial_credit_rules: List[str] = []


class RubricCreate(BaseModel):
    title: str
    description: Optional[str] = None
    status: str = "draft"
    criteria: List[RubricCriterionCreate] = []


class RubricRead(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    status: str = "draft"
    criteria: List[RubricCriterionRead] = []

