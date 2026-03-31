from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class SubmissionAnswerCreate(BaseModel):
    question_id: int
    answer_text: str


class SubmissionAnswerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    submission_id: int
    question_id: int
    answer_text: str
    created_at: datetime


class SubmissionCreate(BaseModel):
    assessment_id: int
    student_name: Optional[str] = None
    answers: List[SubmissionAnswerCreate] = []


class SubmissionUpdate(BaseModel):
    student_name: Optional[str] = None
    answers: Optional[List[SubmissionAnswerCreate]] = None


class SubmissionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    assessment_id: int
    student_name: Optional[str] = None
    created_at: datetime
    answers: List[SubmissionAnswerRead] = []


class BulkUploadFileRow(BaseModel):
    file_name: str
    student_name: str
    question_id: int
    extracted_chars: int
    status: str  # "parsed" | "failed" | "skipped"
    failure_reason: str | None = None


class BulkUploadSubmissionsResponse(BaseModel):
    assessment_id: int
    files_received: int
    parsed_pdfs: int
    submissions_created: int
    answers_created: int
    rows: List[BulkUploadFileRow] = []

