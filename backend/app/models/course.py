from __future__ import annotations

from typing import Optional

from sqlmodel import Field, SQLModel


class CourseBase(SQLModel):
    title: str
    code: Optional[str] = None
    description: Optional[str] = None


class Course(CourseBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
