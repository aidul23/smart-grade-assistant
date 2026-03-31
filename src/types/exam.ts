export type AnswerType = 'mcq' | 'short_answer' | 'descriptive' | 'coding' | 'numerical';

export interface RubricCriterion {
  id: string;
  name: string;
  maxMarks: number;
  description: string;
}

export interface ExamQuestion {
  id: string;
  text: string;
  type?: AnswerType;
  rubric: RubricCriterion[];
  totalMarks: number;
  courseContext?: string;
  topic?: string;
}

export interface StudentAnswer {
  id: string;
  studentName: string;
  questionId: string;
  text: string;
}

export interface CriterionScore {
  criterionId: string;
  criterionName: string;
  maxMarks: number;
  score: number;
  reasoning: string;
  evidence: string[];
  missingConcepts: string[];
  overridden?: boolean;
  overriddenScore?: number;
}

export interface CriticReview {
  fairnessComments: string[];
  inconsistencyFlags: string[];
  suggestions: string[];
}

export interface ConfidenceDetail {
  score: number;
  reasons: string[];
}

export interface RoutingDetail {
  detectedType: string;
  confidence: 'High' | 'Medium' | 'Low';
  reasoning: string;
}

export interface StructuredFeedback {
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

export interface EvaluationResult {
  evaluationId?: number;
  studentId: string;
  studentName: string;
  questionId: string;
  detectedType: AnswerType;
  criterionScores: CriterionScore[];
  totalScore: number;
  totalMaxScore: number;
  confidenceScore: number;
  confidenceReason?: string;
  confidenceDetail: ConfidenceDetail;
  needsReview: boolean;
  reviewReason?: string;
  reviewCategory?: string;
  reviewReasons: string[];
  feedback: string;
  structuredFeedback: StructuredFeedback;
  criticReview: CriticReview;
  routingDetail: RoutingDetail;
  autoInsights: string[];
  appliedMemoryNotes?: string[];
  overridden?: boolean;
  overrideHistory?: OverrideAuditRecord[];
}

export interface AgentStep {
  id: string;
  agentName: string;
  status: 'pending' | 'running' | 'complete';
  message: string;
  detail?: string;
  output?: Record<string, unknown>;
  timestamp: number;
}

export interface CalibrationNote {
  id: string;
  studentName: string;
  criterion: string;
  originalScore: number;
  overriddenScore: number;
  note: string;
  timestamp: number;
}

export interface OverrideAuditRecord {
  id: number;
  evaluation_id: number;
  criterion_evaluation_id?: number | null;
  override_scope: 'criterion' | 'total' | string;
  original_marks: number;
  new_marks: number;
  override_reason: string;
  created_at: string;
}

export interface BatchEvaluationRow {
  evaluationId?: number | null;
  submissionId: number;
  submissionAnswerId: number;
  studentName: string;
  score?: number | null;
  maxScore?: number | null;
  confidence?: number | null;
  needsReview?: boolean | null;
  reviewCategory?: string | null;
  overridden: boolean;
  status: "pending" | "completed" | "failed";
  evaluatedAt?: string | null;
  failureReason?: string | null;
}
