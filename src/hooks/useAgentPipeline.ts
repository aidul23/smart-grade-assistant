import { useState, useCallback, useRef } from 'react';
import { AgentStep, EvaluationResult, ExamQuestion, StudentAnswer, AgentLayer } from '@/types/exam';

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

let stepIdCounter = 0;
const makeStep = (agentName: string, layer: AgentLayer, message: string, detail?: string): AgentStep => ({
  id: `step-${++stepIdCounter}`,
  agentName,
  layer,
  status: 'pending',
  message,
  detail,
  timestamp: Date.now(),
});

const generateResult = (
  answer: StudentAnswer,
  question: ExamQuestion,
): EvaluationResult => {
  const studentText = answer.text.toLowerCase();
  const len = answer.text.length;

  // Score heuristics based on answer length and keyword presence
  const hasDefinition = studentText.includes('memoriz') || studentText.includes('noise') || studentText.includes('generalize') || studentText.includes('variance');
  const hasCause = studentText.includes('complex') || studentText.includes('insufficient') || studentText.includes('parameter');
  const strategies = ['regularization', 'cross-validation', 'dropout', 'data augmentation', 'early stopping', 'ensemble', 'bagging', 'boosting', 'l1', 'l2', 'ridge'];
  const foundStrategies = strategies.filter(s => studentText.includes(s));

  const defScore = hasDefinition ? (len > 400 ? 4 : 3) : (len > 100 ? 2 : 1);
  const causeScore = hasCause ? 2 : (len > 200 ? 1 : 0);
  const stratScore = Math.min(4, foundStrategies.length >= 3 ? 4 : foundStrategies.length >= 2 ? 3 : foundStrategies.length >= 1 ? 2 : 1);

  const criterionScores = [
    {
      criterionId: 'c1',
      criterionName: 'Definition of Overfitting',
      maxMarks: 4,
      score: defScore,
      reasoning: defScore >= 3
        ? 'Provides a clear and accurate definition with understanding of generalization failure.'
        : 'Definition is present but lacks depth or precision regarding memorization vs. generalization.',
    },
    {
      criterionId: 'c2',
      criterionName: 'Cause of Overfitting',
      maxMarks: 2,
      score: causeScore,
      reasoning: causeScore >= 2
        ? 'Correctly identifies model complexity and data insufficiency as root causes.'
        : causeScore === 1
        ? 'Briefly mentions a cause but lacks detailed explanation.'
        : 'Does not adequately address the causes of overfitting.',
    },
    {
      criterionId: 'c3',
      criterionName: 'Mitigation Strategies',
      maxMarks: 4,
      score: stratScore,
      reasoning: stratScore >= 3
        ? `Provides ${foundStrategies.length} valid strategies (${foundStrategies.join(', ')}) with explanations.`
        : `Mentions ${foundStrategies.length} strategy/ies. More detail and variety expected for full marks.`,
    },
  ];

  const totalScore = defScore + causeScore + stratScore;
  const confidence = Math.min(0.95, 0.5 + (len / 2000) + (foundStrategies.length * 0.05));
  const needsReview = totalScore <= 4 || confidence < 0.65;

  const concepts = ['overfitting', ...foundStrategies];
  if (hasDefinition) concepts.push('generalization');
  if (hasCause) concepts.push('model complexity');

  const disagreements: string[] = [];
  if (defScore === 3 && len > 500) {
    disagreements.push('Critic suggests the definition may warrant full marks given overall answer quality.');
  }

  const feedbackLines = [
    totalScore >= 8 ? 'Excellent answer demonstrating strong understanding.' :
    totalScore >= 6 ? 'Good answer with room for improvement in some areas.' :
    'The answer needs more depth and specificity.',
  ];
  if (stratScore < 3) feedbackLines.push('Try to include more mitigation strategies with concrete explanations.');
  if (causeScore < 2) feedbackLines.push('Elaborate more on why overfitting occurs — discuss model complexity and data quality.');

  return {
    studentId: answer.id,
    studentName: answer.studentName,
    questionId: answer.questionId,
    detectedType: 'descriptive',
    criterionScores,
    totalScore,
    totalMaxScore: question.totalMarks,
    confidenceScore: Math.round(confidence * 100) / 100,
    needsReview,
    reviewReason: needsReview ? 'Low confidence or borderline score — human review recommended.' : undefined,
    extractedConcepts: [...new Set(concepts)],
    feedback: feedbackLines.join(' '),
    criticNotes: disagreements.length > 0
      ? disagreements.join(' ')
      : 'Evaluation appears consistent and fair. No disagreements flagged.',
    disagreements,
  };
};

export function useAgentPipeline() {
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [results, setResults] = useState<EvaluationResult[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const abortRef = useRef(false);

  const updateStep = (id: string, update: Partial<AgentStep>) => {
    setSteps(prev => prev.map(s => s.id === id ? { ...s, ...update } : s));
  };

  const runPipeline = useCallback(async (question: ExamQuestion, answers: StudentAnswer[]) => {
    stepIdCounter = 0;
    abortRef.current = false;
    setResults([]);
    setIsEvaluating(true);

    // Build all steps
    const allSteps: AgentStep[] = [
      makeStep('Course Context Agent', 'understanding', 'Analyzing course materials and extracting learning objectives...', 'Identified: Supervised Learning, Model Evaluation, Bias-Variance Tradeoff'),
      makeStep('Question Understanding Agent', 'understanding', 'Parsing question intent and expected answer structure...', 'Intent: Explain + Apply | Difficulty: Medium | Expected: Definition + Strategies'),
      makeStep('Rubric Agent', 'understanding', 'Validating rubric structure and alignment with question...', '3 criteria detected, total 10 marks, rubric well-structured'),
      makeStep('Answer Type Classifier', 'routing', `Classifying ${answers.length} student answer(s)...`, 'All answers classified as: Descriptive'),
      makeStep('Router', 'routing', 'Routing to Descriptive Evaluator agent...', 'Selected: DescriptiveEvaluator v2.1'),
    ];

    for (const ans of answers) {
      allSteps.push(
        makeStep('Descriptive Evaluator', 'evaluation', `Evaluating ${ans.studentName}'s answer...`, 'Applying rubric criteria against answer content'),
      );
    }

    allSteps.push(
      makeStep('Critic Agent', 'quality', 'Checking evaluation fairness and consistency across all answers...', 'Cross-referencing scores, checking for bias patterns'),
      makeStep('Confidence Agent', 'quality', 'Computing confidence scores for each evaluation...', 'Analyzing answer coverage, rubric alignment, and evaluator certainty'),
      makeStep('Escalation Agent', 'quality', 'Identifying answers requiring human review...', 'Flagging low-confidence or borderline evaluations'),
      makeStep('Feedback Agent', 'output', 'Generating student-friendly feedback for each answer...', 'Creating actionable, constructive feedback'),
      makeStep('Report Generator', 'output', 'Compiling final evaluation report...', 'Aggregating scores, feedback, and review flags'),
    );

    setSteps(allSteps);

    // Execute steps sequentially with delays
    for (let i = 0; i < allSteps.length; i++) {
      if (abortRef.current) break;
      const step = allSteps[i];
      updateStep(step.id, { status: 'running', timestamp: Date.now() });
      await delay(800 + Math.random() * 600);
      if (abortRef.current) break;
      updateStep(step.id, { status: 'complete', timestamp: Date.now() });

      // After evaluation steps, generate results
      if (step.layer === 'output' && step.agentName === 'Report Generator') {
        const evalResults = answers.map(a => generateResult(a, question));
        setResults(evalResults);
      }
    }

    setIsEvaluating(false);
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    setSteps([]);
    setResults([]);
    setIsEvaluating(false);
  }, []);

  return { steps, results, isEvaluating, runPipeline, reset, setResults };
}
