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
  overridden?: boolean;
  overriddenScore?: number;
}

export interface EvaluationResult {
  studentId: string;
  studentName: string;
  questionId: string;
  detectedType: AnswerType;
  criterionScores: CriterionScore[];
  totalScore: number;
  totalMaxScore: number;
  confidenceScore: number;
  needsReview: boolean;
  reviewReason?: string;
  feedback: string;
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
