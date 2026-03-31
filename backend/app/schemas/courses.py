from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, ConfigDict


class CourseCreate(BaseModel):
    title: str
    code: Optional[str] = None
    description: Optional[str] = None


class CourseRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    code: Optional[str] = None
    description: Optional[str] = None


class CourseUpdate(BaseModel):
    title: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
