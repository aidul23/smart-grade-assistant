from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class CriterionScore(BaseModel):
    criterionId: str
    criterionName: str
    maxMarks: int
    score: int
    reasoning: str
    evidence: List[str] = Field(default_factory=list)
    missingConcepts: List[str] = Field(default_factory=list)
    overridden: Optional[bool] = None
    overriddenScore: Optional[int] = None


class CriticReview(BaseModel):
    fairnessComments: List[str] = Field(default_factory=list)
    inconsistencyFlags: List[str] = Field(default_factory=list)
    suggestions: List[str] = Field(default_factory=list)


class ConfidenceDetail(BaseModel):
    score: float
    reasons: List[str] = Field(default_factory=list)


class RoutingDetail(BaseModel):
    detectedType: str
    confidence: Literal["High", "Medium", "Low"]
    reasoning: str


class StructuredFeedback(BaseModel):
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    suggestions: List[str] = Field(default_factory=list)


class EvaluationResult(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    studentId: str
    studentName: str
    questionId: str
    detectedType: Literal["mcq", "short_answer", "descriptive", "coding", "numerical"]
    criterionScores: List[CriterionScore] = Field(default_factory=list)
    totalScore: int
    totalMaxScore: int
    confidenceScore: float
    confidenceReason: str = ""
    confidenceDetail: ConfidenceDetail
    needsReview: bool
    reviewReason: str = ""
    reviewCategory: str = "none"
    reviewReasons: List[str] = Field(default_factory=list)
    feedback: str
    structuredFeedback: StructuredFeedback
    criticReview: CriticReview
    routingDetail: RoutingDetail
    autoInsights: List[str] = Field(default_factory=list)
    appliedMemoryNotes: List[str] = Field(default_factory=list)
    overridden: bool = False
    evaluationId: Optional[int] = None
    overrideHistory: List["OverrideAuditRead"] = Field(default_factory=list)


class DescriptiveEvaluateRequest(BaseModel):
    submission_answer_id: int


class BatchEvaluateAssessmentRequest(BaseModel):
    answer_type: Literal["descriptive"] = "descriptive"


class BatchEvaluationRow(BaseModel):
    evaluationId: Optional[int] = None
    submissionId: int
    submissionAnswerId: int
    studentName: str
    score: Optional[float] = None
    maxScore: Optional[float] = None
    confidence: Optional[float] = None
    needsReview: Optional[bool] = None
    reviewCategory: Optional[str] = None
    status: Literal["pending", "completed", "failed"] = "completed"
    evaluatedAt: Optional[str] = None
    failureReason: Optional[str] = None
    overridden: bool = False


class BatchEvaluationResponse(BaseModel):
    assessmentId: int
    rows: List[BatchEvaluationRow] = Field(default_factory=list)


class OverrideAuditCreate(BaseModel):
    evaluation_id: int
    override_scope: Literal["criterion", "total"]
    criterion_id: Optional[int] = None
    criterion_key: Optional[str] = None
    original_marks: float
    new_marks: float
    override_reason: str


class OverrideAuditRead(BaseModel):
    id: int
    evaluation_id: int
    criterion_evaluation_id: Optional[int] = None
    override_scope: str
    original_marks: float
    new_marks: float
    override_reason: str
    created_at: str


class RubricGenerateRequest(BaseModel):
    question_text: str
    course_context: Optional[str] = None
    topic: Optional[str] = None
    answer_type: Literal["descriptive", "short_answer", "coding"] = "descriptive"
    max_criteria: int = 4


class RubricGeneratedCriterion(BaseModel):
    key: str
    name: str
    max_marks: int
    description: str
    keywords_expected: List[str] = Field(default_factory=list)
    partial_credit_rules: List[str] = Field(default_factory=list)


class RubricGenerateResponse(BaseModel):
    title: str
    description: str
    criteria: List[RubricGeneratedCriterion] = Field(default_factory=list)
    needs_instructor_approval: bool = True


EvaluationResult.model_rebuild()

