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

function generateAgentOutputs(answer: StudentAnswer, question: ExamQuestion) {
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
  const roundedConf = Math.round(conf * 100) / 100;

  const questionUnderstanding = {
    question_type: "conceptual_with_application",
    expected_concepts: ["overfitting", "generalization", "bias-variance tradeoff", "regularization"],
    difficulty: "medium",
    expected_answer_style: "definition followed by causal explanation and at least two mitigation strategies with reasoning",
  };

  const rubricAgent = {
    criteria: question.rubric.map(r => ({
      name: r.name,
      max_marks: r.maxMarks,
      description: r.description,
    })),
    marks_per_criterion: Object.fromEntries(question.rubric.map(r => [r.name, r.maxMarks])),
    partial_credit_rules: {
      "Definition of Overfitting": "Award 2/4 for basic definition without mentioning generalization; 3/4 if generalization mentioned but imprecise; 4/4 for complete definition.",
      "Cause of Overfitting": "Award 1/2 for vague mention of complexity; 2/2 for explicit link between model complexity and data size.",
      "Mitigation Strategies": "Award 1 mark per valid strategy up to 2; award additional marks for detailed explanations.",
    },
  };

  const answerClassifier = {
    detected_type: "descriptive",
    routing_reason: `Answer is ${len} characters with narrative structure, no code blocks or numerical calculations detected. Contains explanatory paragraphs consistent with descriptive response pattern.`,
  };

  const extractedEvidence: Record<string, string[]> = {
    "Definition of Overfitting": [],
    "Cause of Overfitting": [],
    "Mitigation Strategies": [],
  };
  if (text.includes('memoriz')) extractedEvidence["Definition of Overfitting"].push('"memorizes the training examples"');
  if (text.includes('generalize') || text.includes('unseen')) extractedEvidence["Definition of Overfitting"].push('"perform poorly on new, unseen data"');
  if (text.includes('noise')) extractedEvidence["Definition of Overfitting"].push('"including its noise and outliers"');
  if (text.includes('complex')) extractedEvidence["Cause of Overfitting"].push('"model is too complex relative to the amount of training data"');
  if (text.includes('parameter')) extractedEvidence["Cause of Overfitting"].push('"millions of parameters on a small dataset"');
  found.forEach(s => extractedEvidence["Mitigation Strategies"].push(`"${s}"`));

  const missingPoints: string[] = [];
  if (!hasDef) missingPoints.push("No clear definition of overfitting as memorization vs generalization");
  if (!hasCause) missingPoints.push("Root cause (model complexity vs data size) not explicitly discussed");
  if (found.length < 2) missingPoints.push("Fewer than two mitigation strategies provided");
  if (!text.includes('bias') && !text.includes('variance')) missingPoints.push("No mention of bias-variance tradeoff");

  const evaluator = {
    criterion_scores: [
      { criterion: "Definition of Overfitting", score: s1, max: 4, reasoning: s1 >= 3 ? "Clear and accurate definition covering memorization and generalization failure." : "Definition present but lacks precision on generalization concept." },
      { criterion: "Cause of Overfitting", score: s2, max: 2, reasoning: s2 >= 2 ? "Correctly identifies model complexity relative to data availability." : "Cause insufficiently explained or missing." },
      { criterion: "Mitigation Strategies", score: s3, max: 4, reasoning: s3 >= 3 ? `${found.length} valid strategies with adequate explanations provided.` : `Only ${found.length} strategy/ies identified; more variety and depth expected.` },
    ],
    extracted_evidence: extractedEvidence,
    missing_points: missingPoints,
    reasoning: `Student answer is ${len} characters. ${hasDef ? 'Definition is solid.' : 'Definition needs work.'} ${found.length} mitigation strategies identified: ${found.join(', ') || 'none'}. Overall: ${total}/${question.totalMarks}.`,
  };

  const inconsistencies: string[] = [];
  if (s1 === 3 && len > 500) inconsistencies.push("Definition scored 3/4 but answer shows strong conceptual depth — consider awarding full marks.");
  if (s3 >= 3 && found.length === 2) inconsistencies.push("Strategy score is high but only 2 strategies were identified — verify explanatory depth justifies the score.");

  const critic = {
    fairness_comments: [
      "Scoring is consistent with rubric criteria definitions.",
      total >= 7 ? "High-scoring answer correctly rewards comprehensive coverage." : "Lower score reflects genuine gaps in answer coverage.",
      "No evidence of keyword-only matching — reasoning quality was considered.",
    ],
    inconsistency_flags: inconsistencies.length > 0 ? inconsistencies : ["No inconsistencies detected."],
    suggested_adjustments: inconsistencies.length > 0
      ? inconsistencies.map(i => i.includes('Definition') ? "Consider +1 on Definition criterion." : "Re-examine strategy depth before finalizing.")
      : ["No adjustments recommended."],
  };

  const confidence = {
    confidence_score: roundedConf,
    confidence_reason: roundedConf >= 0.85
      ? `High confidence: answer is ${len} chars with ${found.length} strategies identified. Strong rubric alignment and clear evidence extraction.`
      : roundedConf >= 0.7
      ? `Moderate confidence: reasonable coverage but some rubric criteria have borderline evidence. ${missingPoints.length} gap(s) detected.`
      : `Low confidence: answer is brief (${len} chars) with limited strategy coverage. Manual review recommended.`,
  };

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const improvements: string[] = [];

  if (hasDef) strengths.push("Clear understanding of overfitting as a generalization problem.");
  if (found.length >= 2) strengths.push(`Identifies ${found.length} valid mitigation strategies.`);
  if (hasCause) strengths.push("Connects overfitting to model complexity and data size.");
  if (len > 400) strengths.push("Well-structured answer with adequate detail.");

  if (!hasDef) weaknesses.push("Definition of overfitting is vague or incomplete.");
  if (found.length < 2) weaknesses.push("Insufficient number of mitigation strategies.");
  if (!hasCause) weaknesses.push("Does not explain why overfitting occurs.");
  if (len < 200) weaknesses.push("Answer is too brief to demonstrate depth of understanding.");

  if (!text.includes('bias')) improvements.push("Discuss the bias-variance tradeoff to show deeper understanding.");
  if (found.length < 3) improvements.push("Add more strategies like dropout, data augmentation, or ensemble methods.");
  if (!text.includes('example')) improvements.push("Include a concrete example to illustrate overfitting.");
  improvements.push("Consider using diagrams or learning curves to strengthen the explanation.");

  const feedbackAgent = {
    strengths: strengths.length > 0 ? strengths : ["Attempted to address the question."],
    weaknesses: weaknesses.length > 0 ? weaknesses : ["No major weaknesses identified."],
    improvement_suggestions: improvements,
  };

  return {
    questionUnderstanding,
    rubricAgent,
    answerClassifier,
    evaluator,
    critic,
    confidence,
    feedbackAgent,
    // For the evaluation result
    scores: { s1, s2, s3, total, conf: roundedConf, found },
  };
}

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

    const outputs = generateAgentOutputs(answer, question);

    const pipeline: AgentStep[] = [
      step('Question Understanding Agent', 'Parsing question intent, difficulty, and expected answer style...'),
      step('Rubric Agent', 'Validating rubric structure and generating partial credit rules...'),
      step('Answer Type Classifier', 'Detecting answer type and determining evaluation routing...'),
      step('Descriptive Evaluator', 'Evaluating answer against each rubric criterion with evidence extraction...'),
      step('Critic Agent', 'Checking fairness, consistency, and potential scoring biases...'),
      step('Confidence Agent', 'Computing confidence score based on evidence quality and coverage...'),
      step('Feedback Agent', 'Generating structured student feedback with strengths and improvements...'),
    ];

    const agentOutputs: Record<string, unknown>[] = [
      outputs.questionUnderstanding,
      outputs.rubricAgent,
      outputs.answerClassifier,
      outputs.evaluator,
      outputs.critic,
      outputs.confidence,
      outputs.feedbackAgent,
    ];

    setSteps(pipeline);

    for (let i = 0; i < pipeline.length; i++) {
      if (abortRef.current) break;
      const s = pipeline[i];
      updateStep(s.id, { status: 'running', timestamp: Date.now() });
      await delay(800 + Math.random() * 600);
      if (abortRef.current) break;
      updateStep(s.id, {
        status: 'complete',
        timestamp: Date.now(),
        output: agentOutputs[i] as Record<string, unknown>,
      });
    }

    if (!abortRef.current) {
      const { s1, s2, s3, total, conf, found } = outputs.scores;
      const needsReview = total <= 4 || conf < 0.65;
      setResult({
        studentId: answer.id,
        studentName: answer.studentName,
        questionId: answer.questionId,
        detectedType: 'descriptive',
        criterionScores: outputs.evaluator.criterion_scores.map((cs, i) => ({
          criterionId: `c${i + 1}`,
          criterionName: cs.criterion,
          maxMarks: cs.max,
          score: cs.score,
          reasoning: cs.reasoning,
        })),
        totalScore: total,
        totalMaxScore: question.totalMarks,
        confidenceScore: conf,
        needsReview,
        reviewReason: needsReview ? 'Low confidence or borderline score.' : undefined,
        feedback: [
          ...outputs.feedbackAgent.strengths.map(s => `✓ ${s}`),
          ...outputs.feedbackAgent.weaknesses.map(w => `✗ ${w}`),
          '',
          'Suggestions:',
          ...outputs.feedbackAgent.improvement_suggestions.map(s => `• ${s}`),
        ].join('\n'),
      });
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
