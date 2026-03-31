from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel


class KnowledgeDocumentBase(SQLModel):
    assessment_id: Optional[int] = Field(default=None, foreign_key="assessment.id")
    question_id: Optional[int] = Field(default=None, foreign_key="question.id")
    rubric_id: Optional[int] = Field(default=None, foreign_key="rubric.id")
    source_name: str
    source_type: str
    content: str
    chunks: List[str] = Field(default_factory=list, sa_column=Column(JSON))
    keywords: List[str] = Field(default_factory=list, sa_column=Column(JSON))


class KnowledgeDocument(KnowledgeDocumentBase, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)
