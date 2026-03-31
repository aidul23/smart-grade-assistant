from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class AssessmentCreate(BaseModel):
    course_id: Optional[int] = None
    title: str
    description: Optional[str] = None


class AssessmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    course_id: Optional[int] = None
    title: str
    description: Optional[str] = None


class AssessmentUpdate(BaseModel):
    course_id: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None

