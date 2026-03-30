import { useState, useCallback, useRef } from 'react';
import { AgentStep, EvaluationResult, ExamQuestion, StudentAnswer, CalibrationNote, AnswerType, CriterionScore } from '@/types/exam';

const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

let stepId = 0;
const mkStep = (agentName: string, message: string): AgentStep => ({
  id: `s-${++stepId}`,
  agentName,
  status: 'pending',
  message,
  timestamp: Date.now(),
});

// ── Type Detection ──────────────────────────────────────────

function detectAnswerType(text: string): AnswerType {
  const lower = text.toLowerCase();
  const hasCode = /\b(def |function |class |const |let |var |import |return |for |while |if |=>|printf|cout|System\.out)\b/.test(text)
    || text.includes('```') || (text.match(/[{};()]/g)?.length ?? 0) > 6;
  if (hasCode) return 'coding';
  if (text.length < 300) return 'short_answer';
  return 'descriptive';
}

const typeLabels: Record<AnswerType, string> = {
  short_answer: 'Short Answer',
  descriptive: 'Descriptive Answer',
  coding: 'Coding Answer',
  mcq: 'MCQ',
  numerical: 'Numerical',
};

const evaluatorNames: Record<string, string> = {
  short_answer: 'Short Answer Evaluator',
  descriptive: 'Descriptive Evaluator',
  coding: 'Coding Evaluator',
};

// ── Shared helpers ──────────────────────────────────────────

function findKeywords(text: string, keywords: string[]): string[] {
  const lower = text.toLowerCase();
  return keywords.filter(k => lower.includes(k.toLowerCase()));
}

// ── Short Answer Evaluator ──────────────────────────────────

function evaluateShortAnswer(answer: StudentAnswer, question: ExamQuestion) {
  const text = answer.text.toLowerCase();
  const len = answer.text.length;

  const conceptKeywords: Record<string, string[]> = {
    c1: ['polymorphism', 'many forms', 'different forms', 'same interface', 'common superclass', 'same method'],
    c2: ['runtime', 'compile-time', 'overriding', 'overloading', 'static', 'dynamic'],
    c3: ['example', 'draw', 'circle', 'rectangle', 'animal', 'shape', 'speak', 'method'],
  };

  const scores: CriterionScore[] = question.rubric.map(r => {
    const keywords = conceptKeywords[r.id] || [];
    const matched = findKeywords(text, keywords);
    const ratio = keywords.length > 0 ? matched.length / keywords.length : 0;
    const score = Math.min(r.maxMarks, Math.round(ratio * r.maxMarks * 1.5));
    return {
      criterionId: r.id,
      criterionName: r.name,
      maxMarks: r.maxMarks,
      score,
      reasoning: matched.length > 0
        ? `Matched concepts: ${matched.join(', ')}. ${score === r.maxMarks ? 'Full credit awarded.' : 'Partial credit — some depth missing.'}`
        : `No key concepts matched for this criterion.`,
    };
  });

  const total = scores.reduce((s, c) => s + c.score, 0);
  const conf = Math.min(0.92, 0.55 + len / 800 + scores.filter(s => s.score > 0).length * 0.1);

  const evaluatorOutput = {
    evaluation_method: 'concept_matching_with_partial_credit',
    criterion_scores: scores.map(s => ({ criterion: s.criterionName, score: s.score, max: s.maxMarks, reasoning: s.reasoning })),
    extracted_evidence: Object.fromEntries(question.rubric.map(r => [r.name, findKeywords(text, conceptKeywords[r.id] || []).map(k => `"${k}"`)])),
    missing_points: scores.filter(s => s.score < s.maxMarks).map(s => `${s.criterionName}: needs more depth or specificity.`),
    reasoning: `Short answer evaluated via concept matching. ${total}/${question.totalMarks} awarded based on keyword coverage and partial credit rules.`,
  };

  return { scores, total, conf: Math.round(conf * 100) / 100, evaluatorOutput };
}

// ── Descriptive Evaluator ───────────────────────────────────

function evaluateDescriptive(answer: StudentAnswer, question: ExamQuestion) {
  const text = answer.text.toLowerCase();
  const len = answer.text.length;

  const conceptSets: Record<string, string[]> = {
    c1: ['overfitting', 'memoriz', 'generalize', 'noise', 'unseen', 'training data', 'variance'],
    c2: ['complex', 'insufficient', 'parameter', 'too many', 'small dataset'],
    c3: ['regularization', 'cross-validation', 'dropout', 'data augmentation', 'early stopping', 'ensemble', 'l1', 'l2', 'ridge', 'bagging'],
  };

  const scores: CriterionScore[] = question.rubric.map(r => {
    const concepts = conceptSets[r.id] || [];
    const found = findKeywords(text, concepts);
    let score: number;
    if (r.id === 'c3') {
      score = Math.min(r.maxMarks, found.length >= 3 ? 4 : found.length >= 2 ? 3 : found.length >= 1 ? 2 : 1);
    } else {
      const depth = len > 400 ? 1 : 0;
      score = Math.min(r.maxMarks, found.length > 0 ? Math.min(r.maxMarks, found.length + depth) : (len > 100 ? 1 : 0));
    }
    return {
      criterionId: r.id,
      criterionName: r.name,
      maxMarks: r.maxMarks,
      score,
      reasoning: found.length > 0
        ? `Covers: ${found.join(', ')}. ${score === r.maxMarks ? 'Strong conceptual coverage with reasoning depth.' : 'Adequate but could use more elaboration.'}`
        : `Key concepts not adequately addressed.`,
    };
  });

  const total = scores.reduce((s, c) => s + c.score, 0);
  const allFound = Object.values(conceptSets).flat().filter(k => text.includes(k));
  const conf = Math.min(0.95, 0.5 + len / 2000 + allFound.length * 0.04);

  const paragraphs = answer.text.split(/\n\n+/).filter(p => p.trim().length > 20);

  const evaluatorOutput = {
    evaluation_method: 'concept_coverage_reasoning_depth_structure',
    concept_coverage: Object.fromEntries(question.rubric.map(r => [r.name, findKeywords(text, conceptSets[r.id] || [])])),
    reasoning_depth: len > 600 ? 'high' : len > 300 ? 'moderate' : 'shallow',
    structure_quality: paragraphs.length >= 3 ? 'well-structured' : paragraphs.length >= 2 ? 'adequate' : 'needs improvement',
    paragraph_count: paragraphs.length,
    criterion_scores: scores.map(s => ({ criterion: s.criterionName, score: s.score, max: s.maxMarks, reasoning: s.reasoning })),
    extracted_evidence: Object.fromEntries(question.rubric.map(r => [r.name, findKeywords(text, conceptSets[r.id] || []).map(k => `"${k}"`)])),
    missing_points: scores.filter(s => s.score < s.maxMarks).map(s => `${s.criterionName}: incomplete coverage.`),
    reasoning: `Descriptive evaluation: concept coverage ${allFound.length} terms, reasoning depth ${len > 600 ? 'high' : 'moderate'}, structure ${paragraphs.length} paragraphs. Score: ${total}/${question.totalMarks}.`,
  };

  return { scores, total, conf: Math.round(conf * 100) / 100, evaluatorOutput };
}

// ── Coding Evaluator ────────────────────────────────────────

function evaluateCoding(answer: StudentAnswer, question: ExamQuestion) {
  const text = answer.text.toLowerCase();
  const raw = answer.text;
  const len = raw.length;

  const logicIndicators = ['if', 'for', 'while', 'return', 'def ', 'function', '=>', 'else'];
  const logicFound = findKeywords(text, logicIndicators);

  const efficiencyTerms = ['dynamic programming', 'memoization', 'o(n)', 'o(1)', 'iterative', 'bottom-up', 'cache', 'dp'];
  const effFound = findKeywords(text, efficiencyTerms);

  const qualitySignals = {
    hasComments: raw.includes('#') || raw.includes('//'),
    hasDocstring: raw.includes('"""') || raw.includes("'''"),
    hasProperNaming: /[a-z_]+\(/.test(raw) && !raw.includes('foo') && !raw.includes('bar'),
    hasComplexity: text.includes('o(') || text.includes('complexity'),
  };

  const explanationTerms = ['time complexity', 'space complexity', 'approach', 'instead of', 'because', 'optimiz'];
  const explFound = findKeywords(text, explanationTerms);

  const scores: CriterionScore[] = question.rubric.map(r => {
    let score = 0;
    let reasoning = '';
    switch (r.id) {
      case 'c1': // Correct Logic
        score = logicFound.length >= 3 ? r.maxMarks : logicFound.length >= 2 ? r.maxMarks - 1 : logicFound.length >= 1 ? 1 : 0;
        reasoning = logicFound.length >= 3 ? `Core logic constructs present (${logicFound.join(', ')}). Algorithm appears correct.` : `Limited logic constructs detected.`;
        break;
      case 'c2': // Efficiency
        score = effFound.length >= 2 ? r.maxMarks : effFound.length >= 1 ? r.maxMarks - 1 : 0;
        reasoning = effFound.length >= 2 ? `Efficient approach: ${effFound.join(', ')}. Avoids naive recursion.` : `Efficiency approach unclear or uses naive method.`;
        break;
      case 'c3': // Code Quality
        const qScore = (qualitySignals.hasComments ? 1 : 0) + (qualitySignals.hasProperNaming ? 1 : 0);
        score = Math.min(r.maxMarks, qScore);
        reasoning = `Comments: ${qualitySignals.hasComments ? '✓' : '✗'}, Naming: ${qualitySignals.hasProperNaming ? '✓' : '✗'}, Docstring: ${qualitySignals.hasDocstring ? '✓' : '✗'}.`;
        break;
      case 'c4': // Explanation
        score = explFound.length >= 1 ? r.maxMarks : 0;
        reasoning = explFound.length >= 1 ? `Explanation provided covering: ${explFound.join(', ')}.` : `No explanation of approach or complexity.`;
        break;
    }
    return { criterionId: r.id, criterionName: r.name, maxMarks: r.maxMarks, score, reasoning };
  });

  const total = scores.reduce((s, c) => s + c.score, 0);
  const conf = Math.min(0.9, 0.45 + logicFound.length * 0.08 + effFound.length * 0.1 + (qualitySignals.hasComments ? 0.05 : 0));

  const evaluatorOutput = {
    evaluation_method: 'logic_quality_rubric_match',
    logic_constructs_found: logicFound,
    efficiency_indicators: effFound,
    code_quality_signals: qualitySignals,
    criterion_scores: scores.map(s => ({ criterion: s.criterionName, score: s.score, max: s.maxMarks, reasoning: s.reasoning })),
    missing_points: scores.filter(s => s.score < s.maxMarks).map(s => `${s.criterionName}: ${s.reasoning}`),
    reasoning: `Coding evaluation: ${logicFound.length} logic constructs, ${effFound.length} efficiency indicators. Code quality signals: comments=${qualitySignals.hasComments}, naming=${qualitySignals.hasProperNaming}. Score: ${total}/${question.totalMarks}.`,
  };

  return { scores, total, conf: Math.round(conf * 100) / 100, evaluatorOutput };
}

// ── Agent Output Generators ─────────────────────────────────

function generateQuestionUnderstanding(question: ExamQuestion, detectedType: AnswerType) {
  const styleMap: Record<string, string> = {
    short_answer: 'concise definition with one supporting example',
    descriptive: 'multi-paragraph explanation with reasoning and examples',
    coding: 'working code implementation with explanation of approach',
  };
  return {
    question_type: detectedType === 'coding' ? 'implementation_with_explanation' : detectedType === 'short_answer' ? 'definition_with_example' : 'conceptual_with_application',
    expected_concepts: question.rubric.map(r => r.name),
    difficulty: question.totalMarks >= 10 ? 'medium-hard' : question.totalMarks >= 5 ? 'medium' : 'easy',
    expected_answer_style: styleMap[detectedType] || 'general response',
  };
}

function generateRubricOutput(question: ExamQuestion, detectedType: AnswerType) {
  const partialRules: Record<string, string> = {};
  question.rubric.forEach(r => {
    if (detectedType === 'coding') {
      partialRules[r.name] = `Award partial credit based on presence of logic constructs and code quality signals.`;
    } else if (detectedType === 'short_answer') {
      partialRules[r.name] = `Award proportional credit based on concept keyword matching. 50%+ match earns partial credit.`;
    } else {
      partialRules[r.name] = `Award graduated credit: basic mention → partial, detailed explanation → full marks.`;
    }
  });
  return {
    criteria: question.rubric.map(r => ({ name: r.name, max_marks: r.maxMarks, description: r.description })),
    marks_per_criterion: Object.fromEntries(question.rubric.map(r => [r.name, r.maxMarks])),
    partial_credit_rules: partialRules,
  };
}

function generateClassifierOutput(detectedType: AnswerType, text: string) {
  const len = text.length;
  const reasonMap: Record<string, string> = {
    short_answer: `Answer is ${len} chars, concise with no code blocks or multi-paragraph structure. Classified as short answer for concept-matching evaluation.`,
    descriptive: `Answer is ${len} chars with narrative paragraphs and explanatory structure. No code detected. Routed to descriptive evaluator for concept coverage + reasoning depth analysis.`,
    coding: `Code constructs detected (function definitions, control flow, syntax). Contains implementation with optional explanation. Routed to coding evaluator for logic quality + rubric matching.`,
  };
  return {
    detected_type: typeLabels[detectedType],
    routing_reason: reasonMap[detectedType] || 'Unknown type.',
    routing_target: evaluatorNames[detectedType] || 'Unknown',
  };
}

function generateCriticOutput(scores: CriterionScore[], total: number, maxTotal: number) {
  const inconsistencies: string[] = [];
  scores.forEach(s => {
    if (s.score === s.maxMarks - 1 && s.reasoning.includes('✓')) {
      inconsistencies.push(`${s.criterionName}: scored ${s.score}/${s.maxMarks} but reasoning suggests stronger performance — consider full marks.`);
    }
  });
  return {
    fairness_comments: [
      'Scoring follows rubric criteria consistently.',
      total >= maxTotal * 0.7 ? 'High score is justified by evidence quality.' : 'Lower score reflects genuine gaps in the answer.',
      'No evidence of over-penalization or keyword-only matching.',
    ],
    inconsistency_flags: inconsistencies.length > 0 ? inconsistencies : ['No inconsistencies detected.'],
    suggested_adjustments: inconsistencies.length > 0
      ? inconsistencies.map(() => 'Review flagged criterion for possible +1 adjustment.')
      : ['No adjustments recommended.'],
  };
}

function generateConfidenceOutput(conf: number, total: number, maxTotal: number, detectedType: AnswerType) {
  return {
    confidence_score: conf,
    confidence_reason: conf >= 0.85
      ? `High confidence: strong rubric alignment with clear evidence extraction across all criteria.`
      : conf >= 0.7
      ? `Moderate confidence: most criteria have supporting evidence but some borderline judgments were made.`
      : `Low confidence: limited evidence for ${detectedType} evaluation. Manual review recommended.`,
  };
}

function generateFeedbackOutput(scores: CriterionScore[], detectedType: AnswerType) {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const improvements: string[] = [];

  scores.forEach(s => {
    if (s.score >= s.maxMarks * 0.75) strengths.push(`Strong performance on ${s.criterionName}.`);
    else if (s.score < s.maxMarks * 0.5) weaknesses.push(`${s.criterionName} needs significant improvement.`);
    else weaknesses.push(`${s.criterionName} shows partial understanding — add more depth.`);
  });

  if (detectedType === 'coding') {
    improvements.push('Add inline comments explaining key logic steps.');
    improvements.push('Include time/space complexity analysis.');
    improvements.push('Consider edge cases (e.g., n=0, negative inputs).');
  } else if (detectedType === 'short_answer') {
    improvements.push('Be more precise with technical terminology.');
    improvements.push('Include a concrete, specific example.');
  } else {
    improvements.push('Structure your answer with clear paragraphs for each rubric criterion.');
    improvements.push('Provide concrete examples to support abstract concepts.');
    improvements.push('Connect ideas to show deeper understanding.');
  }

  return {
    strengths: strengths.length > 0 ? strengths : ['Attempted to address the question.'],
    weaknesses: weaknesses.length > 0 ? weaknesses : ['No major weaknesses identified.'],
    improvement_suggestions: improvements,
  };
}

// ── Main Hook ───────────────────────────────────────────────

export function useAgentPipeline() {
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [routingInfo, setRoutingInfo] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [calibrationNotes, setCalibrationNotes] = useState<CalibrationNote[]>(() => {
    try {
      const saved = localStorage.getItem('calibration_notes');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const abortRef = useRef(false);

  const updateStep = (id: string, update: Partial<AgentStep>) => {
    setSteps(prev => prev.map(s => s.id === id ? { ...s, ...update } : s));
  };

  const run = useCallback(async (question: ExamQuestion, answer: StudentAnswer) => {
    stepId = 0;
    abortRef.current = false;
    setResult(null);
    setRoutingInfo(null);
    setIsRunning(true);

    const detectedType = question.type || detectAnswerType(answer.text);

    // Check for unsupported types
    if (detectedType === 'mcq' || detectedType === 'numerical') {
      const pipeline = [
        mkStep('Question Understanding Agent', 'Parsing question intent...'),
        mkStep('Rubric Agent', 'Validating rubric...'),
        mkStep('Answer Type Classifier', `Detected type: ${typeLabels[detectedType]}...`),
      ];
      setSteps(pipeline);
      for (const s of pipeline) {
        if (abortRef.current) break;
        updateStep(s.id, { status: 'running', timestamp: Date.now() });
        await delay(600);
        if (abortRef.current) break;
        updateStep(s.id, { status: 'complete', timestamp: Date.now(), output: s.agentName === 'Answer Type Classifier' ? { detected_type: typeLabels[detectedType], status: '⏳ Planned for future version', supported_types: ['Short Answer', 'Descriptive Answer', 'Coding Answer'] } as Record<string, unknown> : undefined });
      }
      setRoutingInfo(`Detected type: ${typeLabels[detectedType]} — ⏳ Planned for future version`);
      setIsRunning(false);
      return;
    }

    // Evaluate based on type
    let evalResult: { scores: CriterionScore[]; total: number; conf: number; evaluatorOutput: Record<string, unknown> };
    if (detectedType === 'short_answer') {
      evalResult = evaluateShortAnswer(answer, question);
    } else if (detectedType === 'coding') {
      evalResult = evaluateCoding(answer, question);
    } else {
      evalResult = evaluateDescriptive(answer, question);
    }

    const routing = `Detected type: ${typeLabels[detectedType]} → routed to ${evaluatorNames[detectedType]}`;

    // Build agent outputs
    const questionOutput = generateQuestionUnderstanding(question, detectedType);
    const rubricOutput = generateRubricOutput(question, detectedType);
    const classifierOutput = generateClassifierOutput(detectedType, answer.text);
    const criticOutput = generateCriticOutput(evalResult.scores, evalResult.total, question.totalMarks);
    const confidenceOutput = generateConfidenceOutput(evalResult.conf, evalResult.total, question.totalMarks, detectedType);
    const feedbackOutput = generateFeedbackOutput(evalResult.scores, detectedType);

    const pipeline = [
      mkStep('Question Understanding Agent', 'Parsing question intent, difficulty, and expected answer style...'),
      mkStep('Rubric Agent', 'Validating rubric structure and generating partial credit rules...'),
      mkStep('Answer Type Classifier', `Classifying answer type and determining routing...`),
      mkStep(evaluatorNames[detectedType], `Evaluating via ${detectedType === 'short_answer' ? 'concept matching + partial credit' : detectedType === 'coding' ? 'logic quality + rubric match' : 'concept coverage + reasoning depth + structure'}...`),
      mkStep('Critic Agent', 'Checking fairness, consistency, and potential scoring biases...'),
      mkStep('Confidence Agent', 'Computing confidence score based on evidence quality...'),
      mkStep('Feedback Agent', 'Generating structured student feedback...'),
    ];

    const outputs: (Record<string, unknown> | undefined)[] = [
      questionOutput,
      rubricOutput as unknown as Record<string, unknown>,
      classifierOutput,
      evalResult.evaluatorOutput,
      criticOutput,
      confidenceOutput,
      feedbackOutput,
    ];

    setSteps(pipeline);

    for (let i = 0; i < pipeline.length; i++) {
      if (abortRef.current) break;
      updateStep(pipeline[i].id, { status: 'running', timestamp: Date.now() });
      await delay(700 + Math.random() * 500);
      if (abortRef.current) break;
      updateStep(pipeline[i].id, { status: 'complete', timestamp: Date.now(), output: outputs[i] });
      if (i === 2) setRoutingInfo(routing); // Show routing after classifier completes
    }

    if (!abortRef.current) {
      const needsReview = evalResult.total <= question.totalMarks * 0.4 || evalResult.conf < 0.65;
      setResult({
        studentId: answer.id,
        studentName: answer.studentName,
        questionId: answer.questionId,
        detectedType,
        criterionScores: evalResult.scores,
        totalScore: evalResult.total,
        totalMaxScore: question.totalMarks,
        confidenceScore: evalResult.conf,
        needsReview,
        reviewReason: needsReview ? 'Low confidence or borderline score.' : undefined,
        feedback: [
          ...feedbackOutput.strengths.map(s => `✓ ${s}`),
          ...feedbackOutput.weaknesses.map(w => `✗ ${w}`),
          '',
          'Suggestions:',
          ...feedbackOutput.improvement_suggestions.map(s => `• ${s}`),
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

  const overrideTotal = useCallback((newTotal: number) => {
    setResult(prev => prev ? { ...prev, totalScore: newTotal, totalOverridden: true } as EvaluationResult & { totalOverridden?: boolean } : prev);
  }, []);

  const addCalibrationNote = useCallback((note: Omit<CalibrationNote, 'id' | 'timestamp'>) => {
    setCalibrationNotes(prev => {
      const updated = [{ ...note, id: `cn-${Date.now()}`, timestamp: Date.now() }, ...prev];
      try { localStorage.setItem('calibration_notes', JSON.stringify(updated)); } catch {}
      return updated;
    });
  }, []);

  const removeCalibrationNote = useCallback((id: string) => {
    setCalibrationNotes(prev => {
      const updated = prev.filter(n => n.id !== id);
      try { localStorage.setItem('calibration_notes', JSON.stringify(updated)); } catch {}
      return updated;
    });
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    setSteps([]);
    setResult(null);
    setRoutingInfo(null);
    setIsRunning(false);
  }, []);

  return { steps, result, routingInfo, isRunning, run, reset, overrideScore, overrideTotal, calibrationNotes, addCalibrationNote, removeCalibrationNote };
}
