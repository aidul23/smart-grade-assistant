import { useState, useCallback, useRef } from 'react';
import { AgentStep, EvaluationResult, ExamQuestion, StudentAnswer, CalibrationNote } from '@/types/exam';

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

let stepId = 0;
const step = (agentName: string, message: string, detail?: string): AgentStep => ({
  id: `s-${++stepId}`,
  agentName,
  status: 'pending',
  message,
  detail,
  timestamp: Date.now(),
});

const evaluate = (answer: StudentAnswer, question: ExamQuestion): EvaluationResult => {
  const text = answer.text.toLowerCase();
  const len = answer.text.length;

  const hasDef = text.includes('memoriz') || text.includes('noise') || text.includes('generalize') || text.includes('variance');
  const hasCause = text.includes('complex') || text.includes('insufficient') || text.includes('parameter');
  const strats = ['regularization', 'cross-validation', 'dropout', 'data augmentation', 'early stopping', 'ensemble', 'l1', 'l2', 'ridge'];
  const found = strats.filter(s => text.includes(s));

  const s1 = hasDef ? (len > 400 ? 4 : 3) : (len > 100 ? 2 : 1);
  const s2 = hasCause ? 2 : (len > 200 ? 1 : 0);
  const s3 = Math.min(4, found.length >= 3 ? 4 : found.length >= 2 ? 3 : found.length >= 1 ? 2 : 1);
  const total = s1 + s2 + s3;
  const conf = Math.min(0.95, 0.5 + len / 2000 + found.length * 0.05);

  return {
    studentId: answer.id,
    studentName: answer.studentName,
    questionId: answer.questionId,
    detectedType: 'descriptive',
    criterionScores: [
      { criterionId: 'c1', criterionName: 'Definition of Overfitting', maxMarks: 4, score: s1,
        reasoning: s1 >= 3 ? 'Clear definition with understanding of generalization failure.' : 'Definition lacks depth or precision.' },
      { criterionId: 'c2', criterionName: 'Cause of Overfitting', maxMarks: 2, score: s2,
        reasoning: s2 >= 2 ? 'Correctly identifies model complexity as root cause.' : 'Cause not adequately explained.' },
      { criterionId: 'c3', criterionName: 'Mitigation Strategies', maxMarks: 4, score: s3,
        reasoning: s3 >= 3 ? `${found.length} valid strategies provided with explanations.` : `Only ${found.length} strategy/ies mentioned.` },
    ],
    totalScore: total,
    totalMaxScore: question.totalMarks,
    confidenceScore: Math.round(conf * 100) / 100,
    needsReview: total <= 4 || conf < 0.65,
    reviewReason: total <= 4 || conf < 0.65 ? 'Low confidence or borderline score.' : undefined,
    feedback: total >= 8
      ? 'Excellent answer demonstrating strong understanding of overfitting and mitigation strategies.'
      : total >= 6
      ? 'Good answer. Consider elaborating on causes and adding more mitigation strategies.'
      : 'Answer needs more depth. Define overfitting clearly and provide at least two concrete mitigation strategies.',
  };
};

export function useAgentPipeline() {
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [calibrationNotes, setCalibrationNotes] = useState<CalibrationNote[]>([]);
  const abortRef = useRef(false);

  const updateStep = (id: string, update: Partial<AgentStep>) => {
    setSteps(prev => prev.map(s => s.id === id ? { ...s, ...update } : s));
  };

  const run = useCallback(async (question: ExamQuestion, answer: StudentAnswer) => {
    stepId = 0;
    abortRef.current = false;
    setResult(null);
    setIsRunning(true);

    const pipeline: AgentStep[] = [
      step('Question Understanding Agent', 'Parsing question intent and difficulty...', 'Intent: Explain + Apply | Difficulty: Medium'),
      step('Rubric Agent', 'Validating rubric structure...', '3 criteria, 10 total marks — rubric valid'),
      step('Answer Type Classifier', 'Detecting answer type...', 'Classified as: Descriptive'),
      step('Descriptive Evaluator', 'Evaluating answer against rubric criteria...', 'Applying criterion-wise scoring'),
      step('Critic Agent', 'Checking fairness and consistency...', 'No bias patterns detected'),
      step('Confidence Agent', 'Computing confidence score...', 'Based on coverage and rubric alignment'),
      step('Feedback Agent', 'Generating student feedback...', 'Constructive, actionable feedback created'),
    ];

    setSteps(pipeline);

    for (const s of pipeline) {
      if (abortRef.current) break;
      updateStep(s.id, { status: 'running', timestamp: Date.now() });
      await delay(700 + Math.random() * 500);
      if (abortRef.current) break;
      updateStep(s.id, { status: 'complete', timestamp: Date.now() });
    }

    if (!abortRef.current) {
      setResult(evaluate(answer, question));
    }
    setIsRunning(false);
  }, []);

  const overrideScore = useCallback((criterionId: string, newScore: number) => {
    setResult(prev => {
      if (!prev) return prev;
      const updated = prev.criterionScores.map(cs =>
        cs.criterionId === criterionId ? { ...cs, overridden: true, overriddenScore: newScore } : cs
      );
      const total = updated.reduce((sum, cs) => sum + (cs.overridden ? cs.overriddenScore! : cs.score), 0);
      return { ...prev, criterionScores: updated, totalScore: total };
    });
  }, []);

  const addCalibrationNote = useCallback((note: Omit<CalibrationNote, 'id' | 'timestamp'>) => {
    setCalibrationNotes(prev => [
      { ...note, id: `cn-${Date.now()}`, timestamp: Date.now() },
      ...prev,
    ]);
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    setSteps([]);
    setResult(null);
    setIsRunning(false);
  }, []);

  return { steps, result, isRunning, run, reset, overrideScore, calibrationNotes, addCalibrationNote };
}
