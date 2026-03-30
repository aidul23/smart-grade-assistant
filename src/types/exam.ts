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
  extractedConcepts: string[];
  feedback: string;
  criticNotes: string;
  disagreements: string[];
}

export type AgentLayer = 'understanding' | 'routing' | 'evaluation' | 'quality' | 'output';

export interface AgentStep {
  id: string;
  agentName: string;
  layer: AgentLayer;
  status: 'pending' | 'running' | 'complete' | 'error';
  message: string;
  detail?: string;
  timestamp: number;
}

export interface ExamSession {
  question: ExamQuestion;
  answers: StudentAnswer[];
  results: EvaluationResult[];
  agentSteps: AgentStep[];
  isEvaluating: boolean;
  currentStep: number;
}
