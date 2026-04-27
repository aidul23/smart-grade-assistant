from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class QuestionCreate(BaseModel):
    assessment_id: int
    rubric_id: int
    prompt: str
    answer_type: str
    total_marks: int
    course_context: Optional[str] = None
    topic: Optional[str] = None
    model_answer: Optional[str] = None


class QuestionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    assessment_id: int
    rubric_id: int
    prompt: str
    answer_type: str
    total_marks: int
    course_context: Optional[str] = None
    topic: Optional[str] = None
    model_answer: Optional[str] = None


class QuestionUpdate(BaseModel):
    prompt: Optional[str] = None
    answer_type: Optional[str] = None
    total_marks: Optional[int] = None
    course_context: Optional[str] = None
    topic: Optional[str] = None
    model_answer: Optional[str] = None


class RubricCriterionDraft(BaseModel):
    name: str
    description: str
    max_marks: int
    keywords_expected: list[str] = []
    partial_credit_rules: list[str] = []


class GeneratedRubricDraft(BaseModel):
    criteria: list[RubricCriterionDraft]
    status: str = "draft"


class QuestionGenerateRubricRequest(BaseModel):
    question_text: Optional[str] = None
    parsed_questions: list[str] = []
    teacher_instruction: Optional[str] = None
    course_context: Optional[str] = None
    model_answer: Optional[str] = None
    total_marks: Optional[int] = None


class QuestionApproveRubricRequest(BaseModel):
    criteria: list[RubricCriterionDraft]
    status: str = "approved"


class ParsedQuestionItem(BaseModel):
    index: int
    text: str
    marks: int | None = None


class ParseQuestionDocumentResponse(BaseModel):
    source_name: str
    source_type: str
    status: str = "completed"
    parsed_questions: list[ParsedQuestionItem] = []
    extracted_preview: str = ""

