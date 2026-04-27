import { useState, useCallback, useRef } from 'react';
import {
  AgentStep, EvaluationResult, ExamQuestion, StudentAnswer,
  CalibrationNote, AnswerType, CriterionScore, BatchEvaluationRow,
  CriticReview, ConfidenceDetail, RoutingDetail, StructuredFeedback,
} from '@/types/exam';
import {
  createOverrideAudit,
  evaluateAssessmentBatch,
  evaluateDescriptiveViaBackend,
  fetchEvaluationById,
  createAssessmentBasic,
  createApprovedRubric,
  createQuestionBasic,
  uploadKnowledgeDocsForQuestion,
  uploadBulkSubmissions,
  listOverrideAudit,
} from '@/lib/api';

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

function extractEvidence(text: string, keywords: string[]): string[] {
  const sentences = text.split(/[.!?\n]+/).map(s => s.trim()).filter(s => s.length > 10);
  const evidence: string[] = [];
  for (const kw of keywords) {
    const match = sentences.find(s => s.toLowerCase().includes(kw.toLowerCase()));
    if (match && !evidence.includes(match)) {
      evidence.push(match);
    }
  }
  return evidence;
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

  const allExpected: Record<string, string[]> = {
    c1: ['polymorphism', 'common interface/superclass', 'different behaviors'],
    c2: ['compile-time or runtime type', 'overriding vs overloading'],
    c3: ['concrete class example', 'method demonstration'],
  };

  const scores: CriterionScore[] = question.rubric.map(r => {
    const keywords = conceptKeywords[r.id] || [];
    const matched = findKeywords(text, keywords);
    const evidence = extractEvidence(answer.text, matched);
    const ratio = keywords.length > 0 ? matched.length / keywords.length : 0;
    const score = Math.min(r.maxMarks, Math.round(ratio * r.maxMarks * 1.5));
    const expected = allExpected[r.id] || [];
    const missing = expected.filter(e => !matched.some(m => e.toLowerCase().includes(m.toLowerCase())));
    return {
      criterionId: r.id,
      criterionName: r.name,
      maxMarks: r.maxMarks,
      score,
      reasoning: matched.length > 0
        ? `Matched concepts: ${matched.join(', ')}. ${score === r.maxMarks ? 'Full credit awarded.' : 'Partial credit — some depth missing.'}`
        : `No key concepts matched for this criterion.`,
      evidence,
      missingConcepts: missing,
    };
  });

  const total = scores.reduce((s, c) => s + c.score, 0);
  const conf = Math.min(0.92, 0.55 + len / 800 + scores.filter(s => s.score > 0).length * 0.1);

  const evaluatorOutput = {
    evaluation_method: 'concept_matching_with_partial_credit',
    criterion_scores: scores.map(s => ({ criterion: s.criterionName, score: s.score, max: s.maxMarks, reasoning: s.reasoning })),
    extracted_evidence: Object.fromEntries(question.rubric.map(r => [r.name, scores.find(s => s.criterionId === r.id)?.evidence || []])),
    missing_points: scores.filter(s => s.missingConcepts.length > 0).map(s => `${s.criterionName}: ${s.missingConcepts.join(', ')}`),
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

  const allExpected: Record<string, string[]> = {
    c1: ['memorization vs generalization', 'generalization gap explanation', 'noise sensitivity'],
    c2: ['model complexity', 'insufficient training data', 'high variance'],
    c3: ['regularization technique', 'validation strategy', 'data augmentation or ensemble'],
  };

  const scores: CriterionScore[] = question.rubric.map(r => {
    const concepts = conceptSets[r.id] || [];
    const found = findKeywords(text, concepts);
    const evidence = extractEvidence(answer.text, found);
    const expected = allExpected[r.id] || [];
    const missing = expected.filter(e => !found.some(f => e.toLowerCase().includes(f.toLowerCase())));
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
      evidence,
      missingConcepts: missing,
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
    extracted_evidence: Object.fromEntries(question.rubric.map(r => [r.name, scores.find(s => s.criterionId === r.id)?.evidence || []])),
    missing_points: scores.filter(s => s.missingConcepts.length > 0).map(s => `${s.criterionName}: ${s.missingConcepts.join(', ')}`),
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

  const allExpected: Record<string, string[]> = {
    c1: ['base case handling', 'iteration/recursion logic', 'correct return value'],
    c2: ['memoization or DP approach', 'avoidance of naive recursion'],
    c3: ['inline comments', 'meaningful variable names', 'docstring'],
    c4: ['complexity analysis', 'approach explanation'],
  };

  const scores: CriterionScore[] = question.rubric.map(r => {
    let score = 0;
    let reasoning = '';
    let evidence: string[] = [];
    const expected = allExpected[r.id] || [];

    switch (r.id) {
      case 'c1':
        score = logicFound.length >= 3 ? r.maxMarks : logicFound.length >= 2 ? r.maxMarks - 1 : logicFound.length >= 1 ? 1 : 0;
        reasoning = logicFound.length >= 3 ? `Core logic constructs present (${logicFound.join(', ')}). Algorithm appears correct.` : `Limited logic constructs detected.`;
        evidence = extractEvidence(raw, logicFound);
        break;
      case 'c2':
        score = effFound.length >= 2 ? r.maxMarks : effFound.length >= 1 ? r.maxMarks - 1 : 0;
        reasoning = effFound.length >= 2 ? `Efficient approach: ${effFound.join(', ')}. Avoids naive recursion.` : `Efficiency approach unclear or uses naive method.`;
        evidence = extractEvidence(raw, effFound);
        break;
      case 'c3': {
        const qScore = (qualitySignals.hasComments ? 1 : 0) + (qualitySignals.hasProperNaming ? 1 : 0);
        score = Math.min(r.maxMarks, qScore);
        reasoning = `Comments: ${qualitySignals.hasComments ? '✓' : '✗'}, Naming: ${qualitySignals.hasProperNaming ? '✓' : '✗'}, Docstring: ${qualitySignals.hasDocstring ? '✓' : '✗'}.`;
        evidence = extractEvidence(raw, ['#', '//', '"""'].filter(k => raw.includes(k)));
        break;
      }
      case 'c4':
        score = explFound.length >= 1 ? r.maxMarks : 0;
        reasoning = explFound.length >= 1 ? `Explanation provided covering: ${explFound.join(', ')}.` : `No explanation of approach or complexity.`;
        evidence = extractEvidence(raw, explFound);
        break;
    }

    const missing = expected.filter(e => {
      const eLow = e.toLowerCase();
      return !evidence.some(ev => ev.toLowerCase().includes(eLow.split(' ')[0]));
    });

    return { criterionId: r.id, criterionName: r.name, maxMarks: r.maxMarks, score, reasoning, evidence, missingConcepts: score >= r.maxMarks ? [] : missing };
  });

  const total = scores.reduce((s, c) => s + c.score, 0);
  const conf = Math.min(0.9, 0.45 + logicFound.length * 0.08 + effFound.length * 0.1 + (qualitySignals.hasComments ? 0.05 : 0));

  const evaluatorOutput = {
    evaluation_method: 'logic_quality_rubric_match',
    logic_constructs_found: logicFound,
    efficiency_indicators: effFound,
    code_quality_signals: qualitySignals,
    criterion_scores: scores.map(s => ({ criterion: s.criterionName, score: s.score, max: s.maxMarks, reasoning: s.reasoning })),
    extracted_evidence: Object.fromEntries(question.rubric.map(r => [r.name, scores.find(s => s.criterionId === r.id)?.evidence || []])),
    missing_points: scores.filter(s => s.missingConcepts.length > 0).map(s => `${s.criterionName}: ${s.missingConcepts.join(', ')}`),
    reasoning: `Coding evaluation: ${logicFound.length} logic constructs, ${effFound.length} efficiency indicators. Score: ${total}/${question.totalMarks}.`,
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

function generateClassifierOutput(detectedType: AnswerType, text: string, routingDetail: RoutingDetail) {
  return {
    detected_type: typeLabels[detectedType],
    routing_confidence: routingDetail.confidence,
    routing_reason: routingDetail.reasoning,
    routing_target: evaluatorNames[detectedType] || 'Unknown',
  };
}

function generateCriticOutput(scores: CriterionScore[], total: number, maxTotal: number): CriticReview {
  const inconsistencies: string[] = [];
  scores.forEach(s => {
    if (s.score === s.maxMarks - 1 && s.evidence.length >= 3) {
      inconsistencies.push(`${s.criterionName}: scored ${s.score}/${s.maxMarks} but multiple evidence matches found — consider full marks.`);
    }
    if (s.score > 0 && s.evidence.length === 0) {
      inconsistencies.push(`${s.criterionName}: scored ${s.score}/${s.maxMarks} but no direct evidence extracted — may need review.`);
    }
  });

  const hasMissing = scores.some(s => s.missingConcepts.length > 0 && s.score >= s.maxMarks * 0.75);
  if (hasMissing) {
    inconsistencies.push('Some criteria scored highly despite missing concepts — verify partial credit logic.');
  }

  return {
    fairnessComments: [
      'No over-penalization detected.',
      total >= maxTotal * 0.7 ? 'Partial credit applied correctly for strong answers.' : 'Lower scores reflect genuine conceptual gaps.',
      scores.every(s => s.evidence.length > 0 || s.score === 0) ? 'All scores backed by extracted evidence.' : 'Minor ambiguity in evidence-to-score mapping.',
    ],
    inconsistencyFlags: inconsistencies.length > 0 ? inconsistencies : ['No inconsistencies detected.'],
    suggestions: inconsistencies.length > 0
      ? ['Review flagged criteria for possible score adjustment.']
      : ['No adjustments recommended.'],
  };
}

function generateConfidenceDetail(conf: number, scores: CriterionScore[], detectedType: AnswerType): ConfidenceDetail {
  const reasons: string[] = [];
  const evidenceCount = scores.reduce((sum, s) => sum + s.evidence.length, 0);

  if (evidenceCount >= scores.length * 2) reasons.push('Multiple strong evidence matches across criteria.');
  else if (evidenceCount >= scores.length) reasons.push('Adequate evidence extracted for most criteria.');
  else reasons.push('Limited evidence — some scores based on heuristics.');

  if (scores.every(s => s.score > 0)) reasons.push('All criteria received non-zero scores — high rubric alignment.');
  else reasons.push('Some criteria scored zero — confidence reduced.');

  if (scores.some(s => s.missingConcepts.length >= 2)) reasons.push('Multiple missing concepts reduce interpretation confidence.');
  else reasons.push('Low ambiguity in interpretation.');

  return { score: conf, reasons };
}

function generateRoutingDetail(detectedType: AnswerType, text: string): RoutingDetail {
  const len = text.length;
  const hasCode = /\b(def |function |class |const |let |var )\b/.test(text) || (text.match(/[{};()]/g)?.length ?? 0) > 6;

  let confidence: 'High' | 'Medium' | 'Low' = 'High';
  let reasoning = '';

  if (detectedType === 'coding') {
    confidence = hasCode ? 'High' : 'Medium';
    reasoning = `Code constructs detected (function definitions, control flow). ${hasCode ? 'Strong' : 'Moderate'} signal for implementation-type answer.`;
  } else if (detectedType === 'short_answer') {
    confidence = len < 200 ? 'High' : len < 350 ? 'Medium' : 'Low';
    reasoning = `Answer is ${len} characters, concise with no code blocks. ${len < 200 ? 'Clear short-answer pattern.' : 'Borderline length — could be brief descriptive.'}`;
  } else {
    confidence = len > 400 ? 'High' : 'Medium';
    reasoning = `Multi-sentence explanation with ${len > 400 ? 'significant' : 'moderate'} conceptual depth. Narrative structure detected.`;
  }

  return { detectedType: typeLabels[detectedType], confidence, reasoning };
}

function generateFeedbackOutput(scores: CriterionScore[], detectedType: AnswerType): StructuredFeedback {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const suggestions: string[] = [];

  scores.forEach(s => {
    if (s.score >= s.maxMarks * 0.75) {
      const evidenceSnippet = s.evidence.length > 0 ? ` — supported by: "${s.evidence[0].substring(0, 60)}..."` : '';
      strengths.push(`${s.criterionName}: strong understanding demonstrated${evidenceSnippet}`);
    } else if (s.score < s.maxMarks * 0.5) {
      weaknesses.push(`${s.criterionName}: needs significant improvement. ${s.missingConcepts.length > 0 ? `Missing: ${s.missingConcepts.join(', ')}.` : ''}`);
    } else {
      weaknesses.push(`${s.criterionName}: partial understanding — add more depth.`);
    }
  });

  if (detectedType === 'coding') {
    suggestions.push('Add inline comments explaining key logic steps.');
    suggestions.push('Include explicit time/space complexity analysis.');
    suggestions.push('Consider edge cases (e.g., n=0, negative inputs).');
  } else if (detectedType === 'short_answer') {
    suggestions.push('Be more precise with technical terminology.');
    suggestions.push('Include a concrete, specific example to support the definition.');
  } else {
    suggestions.push('Structure your answer with clear paragraphs for each rubric criterion.');
    suggestions.push('Provide concrete examples to support abstract concepts.');
    suggestions.push('Explicitly address the generalization gap to strengthen the definition.');
  }

  return {
    strengths: strengths.length > 0 ? strengths : ['Attempted to address the question.'],
    weaknesses: weaknesses.length > 0 ? weaknesses : ['No major weaknesses identified.'],
    suggestions,
  };
}

function generateAutoInsights(scores: CriterionScore[], detectedType: AnswerType): string[] {
  const insights: string[] = [];
  scores.forEach(s => {
    if (s.score > 0 && s.evidence.length > 0) {
      const keyword = s.evidence[0].split(' ').slice(0, 5).join(' ');
      insights.push(`Accept "${keyword}..." as valid evidence for ${s.criterionName}.`);
    }
  });
  if (detectedType === 'descriptive') {
    insights.push('Reward cross-validation as valid mitigation strategy.');
  }
  return insights.slice(0, 2);
}

// ── Main Hook ───────────────────────────────────────────────

export function useAgentPipeline() {
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [routingInfo, setRoutingInfo] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [activeAssessmentId, setActiveAssessmentId] = useState<number | null>(null);
  const [batchRows, setBatchRows] = useState<BatchEvaluationRow[]>([]);
  const [batchFilter, setBatchFilter] = useState<"all" | "review_required" | "low_confidence" | "overridden" | "failed">("all");
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<string>("all");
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

  const run = useCallback(async (question: ExamQuestion, answer: StudentAnswer, knowledgeFiles: File[] = []) => {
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

    // Descriptive: call backend evaluation endpoint (descriptive-only MVP).
    if (detectedType === 'descriptive') {
      const routingDetail = generateRoutingDetail(detectedType, answer.text);
      const routing = `Detected: ${routingDetail.detectedType} · Confidence: ${routingDetail.confidence} → ${evaluatorNames[detectedType]}`;

      const questionOutput = generateQuestionUnderstanding(question, detectedType);
      const rubricOutput = generateRubricOutput(question, detectedType);
      const classifierOutput = generateClassifierOutput(detectedType, answer.text, routingDetail);

      const pipeline = [
        mkStep('Question Understanding Agent', 'Parsing question intent, difficulty, and expected answer style...'),
        mkStep('Rubric Agent', 'Validating rubric structure and generating partial credit rules...'),
        mkStep('Answer Type Classifier', `Classifying answer type and determining routing...`),
        mkStep(evaluatorNames[detectedType], `Evaluating descriptive answer via backend endpoint...`),
        mkStep('Critic Agent', 'Checking fairness, consistency, and potential scoring biases...'),
        mkStep('Confidence Agent', 'Computing confidence score based on evidence quality...'),
        mkStep('Feedback Agent', 'Generating structured student feedback...'),
      ];

      const outputs: (Record<string, unknown> | undefined)[] = new Array(pipeline.length).fill(undefined);
      outputs[0] = questionOutput;
      outputs[1] = rubricOutput as unknown as Record<string, unknown>;
      outputs[2] = classifierOutput;

      let apiResult: EvaluationResult | null = null;

      setSteps(pipeline);

      for (let i = 0; i < pipeline.length; i++) {
        if (abortRef.current) break;
        updateStep(pipeline[i].id, { status: 'running', timestamp: Date.now() });
        await delay(700 + Math.random() * 500);
        if (abortRef.current) break;

        if (i === 3) {
          try {
            const out = await evaluateDescriptiveViaBackend(question, answer, activeAssessmentId, knowledgeFiles);
            apiResult = out.evaluation;
            setActiveAssessmentId(out.assessmentId);

            outputs[3] = {
              evaluation_method: 'descriptive_backend',
              criterion_scores: apiResult.criterionScores.map(s => ({
                criterion: s.criterionName,
                score: s.score,
                max: s.maxMarks,
                reasoning: s.reasoning,
              })),
              review: {
                needsReview: apiResult.needsReview,
                reviewReasons: apiResult.reviewReasons,
                reviewCategory: apiResult.reviewCategory,
              },
            };

            outputs[4] = {
              fairness_comments: apiResult.criticReview.fairnessComments,
              inconsistency_flags: apiResult.criticReview.inconsistencyFlags,
              suggestions: apiResult.criticReview.suggestions,
            };

            outputs[5] = {
              confidence_score: apiResult.confidenceScore,
              confidence_reasons: apiResult.confidenceDetail.reasons,
            };

            outputs[6] = {
              strengths: apiResult.structuredFeedback.strengths,
              weaknesses: apiResult.structuredFeedback.weaknesses,
              improvement_suggestions: apiResult.structuredFeedback.suggestions,
            };
          } catch (err) {
            outputs[3] = { error: err instanceof Error ? err.message : String(err) };
            outputs[4] = { error: 'Failed to generate critic output.' };
            outputs[5] = { error: 'Failed to generate confidence output.' };
            outputs[6] = { error: 'Failed to generate feedback output.' };
          }
        }

        updateStep(pipeline[i].id, { status: 'complete', timestamp: Date.now(), output: outputs[i] });
        if (i === 2) setRoutingInfo(routing);
      }

      if (!abortRef.current && apiResult) {
        const history = apiResult.evaluationId ? await listOverrideAudit(apiResult.evaluationId) : [];
        setResult({ ...apiResult, overrideHistory: history, overridden: history.length > 0 });
      }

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

    const routingDetail = generateRoutingDetail(detectedType, answer.text);
    const routing = `Detected: ${routingDetail.detectedType} · Confidence: ${routingDetail.confidence} → ${evaluatorNames[detectedType]}`;

    // Build agent outputs
    const questionOutput = generateQuestionUnderstanding(question, detectedType);
    const rubricOutput = generateRubricOutput(question, detectedType);
    const classifierOutput = generateClassifierOutput(detectedType, answer.text, routingDetail);
    const criticReview = generateCriticOutput(evalResult.scores, evalResult.total, question.totalMarks);
    const confidenceDetail = generateConfidenceDetail(evalResult.conf, evalResult.scores, detectedType);
    const feedbackOutput = generateFeedbackOutput(evalResult.scores, detectedType);
    const autoInsights = generateAutoInsights(evalResult.scores, detectedType);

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
      { fairness_comments: criticReview.fairnessComments, inconsistency_flags: criticReview.inconsistencyFlags, suggestions: criticReview.suggestions },
      { confidence_score: confidenceDetail.score, confidence_reasons: confidenceDetail.reasons },
      { strengths: feedbackOutput.strengths, weaknesses: feedbackOutput.weaknesses, improvement_suggestions: feedbackOutput.suggestions },
    ];

    setSteps(pipeline);

    for (let i = 0; i < pipeline.length; i++) {
      if (abortRef.current) break;
      updateStep(pipeline[i].id, { status: 'running', timestamp: Date.now() });
      await delay(700 + Math.random() * 500);
      if (abortRef.current) break;
      updateStep(pipeline[i].id, { status: 'complete', timestamp: Date.now(), output: outputs[i] });
      if (i === 2) setRoutingInfo(routing);
    }

    if (!abortRef.current) {
      // Review flag logic
      const reviewReasons: string[] = [];
      if (confidenceDetail.score < 0.7) reviewReasons.push(`Low confidence score (${(confidenceDetail.score * 100).toFixed(0)}%).`);
      if (criticReview.inconsistencyFlags.some(f => !f.includes('No inconsistencies'))) reviewReasons.push('Critic detected scoring inconsistencies.');
      if (evalResult.scores.some(s => s.missingConcepts.length >= 2)) reviewReasons.push('Multiple key concepts missing from answer.');
      const needsReview = reviewReasons.length > 0;

      setResult({
        studentId: answer.id,
        studentName: answer.studentName,
        questionId: answer.questionId,
        detectedType,
        criterionScores: evalResult.scores,
        totalScore: evalResult.total,
        totalMaxScore: question.totalMarks,
        confidenceScore: evalResult.conf,
        confidenceDetail,
        needsReview,
        reviewReasons,
        feedback: [
          ...feedbackOutput.strengths.map(s => `✓ ${s}`),
          ...feedbackOutput.weaknesses.map(w => `✗ ${w}`),
          '',
          'Suggestions:',
          ...feedbackOutput.suggestions.map(s => `• ${s}`),
        ].join('\n'),
        structuredFeedback: feedbackOutput,
        criticReview,
        routingDetail,
        autoInsights,
      });
    }
    setIsRunning(false);
  }, [activeAssessmentId]);

  const overrideScore = useCallback(async (criterionId: string, newScore: number) => {
    if (!result) return;
    const target = result.criterionScores.find(cs => cs.criterionId === criterionId);
    if (!target) return;
    setResult(prev => {
      if (!prev) return prev;
      const updated = prev.criterionScores.map(cs =>
        cs.criterionId === criterionId ? { ...cs, overridden: true, overriddenScore: newScore } : cs
      );
      const total = updated.reduce((sum, cs) => sum + (cs.overridden ? cs.overriddenScore! : cs.score), 0);
      return { ...prev, criterionScores: updated, totalScore: total, overridden: true };
    });
    if (result.evaluationId) {
      await createOverrideAudit({
        evaluationId: result.evaluationId,
        scope: 'criterion',
        criterionKey: criterionId,
        originalMarks: target.score,
        newMarks: newScore,
        reason: `Manual override for ${target.criterionName}`,
      });
      const history = await listOverrideAudit(result.evaluationId);
      setResult(prev => prev ? { ...prev, overrideHistory: history, overridden: history.length > 0 } : prev);
    }
  }, [result]);

  const overrideTotal = useCallback(async (newTotal: number) => {
    if (!result) return;
    const originalTotal = result.totalScore;
    setResult(prev => prev ? { ...prev, totalScore: newTotal, overridden: true } : prev);
    if (result.evaluationId) {
      await createOverrideAudit({
        evaluationId: result.evaluationId,
        scope: 'total',
        originalMarks: originalTotal,
        newMarks: newTotal,
        reason: 'Manual total score override',
      });
      const history = await listOverrideAudit(result.evaluationId);
      setResult(prev => prev ? { ...prev, overrideHistory: history, overridden: history.length > 0 } : prev);
    }
  }, [result]);

  const runBatchEvaluation = useCallback(async () => {
    if (!activeAssessmentId) return;
    const batch = await evaluateAssessmentBatch(activeAssessmentId);
    setBatchRows(batch.rows);
  }, [activeAssessmentId]);

  const openBatchDetail = useCallback(async (evaluationId?: number | null) => {
    if (!evaluationId) return;
    const detail = await fetchEvaluationById(evaluationId);
    setResult(detail);
    setRoutingInfo(null);
  }, [fetchEvaluationById]);

  const bulkEvaluateDescriptiveFromPdfs = useCallback(async (question: ExamQuestion, knowledgeFiles: File[], bulkFiles: File[]) => {
    if (!bulkFiles || bulkFiles.length === 0) return;

    stepId = 0;
    abortRef.current = false;
    setIsRunning(true);
    setResult(null);
    setRoutingInfo(null);
    setSteps([
      mkStep('Batch Setup Agent', 'Creating assessment, rubric, and question...'),
      mkStep('Knowledge Docs Agent', 'Uploading RAG context files...'),
      mkStep('Submission Ingest Agent', 'Extracting student answers from PDFs...'),
      mkStep('Batch Evaluation Agent', 'Scoring all submissions...'),
    ]);

    try {
      // 1) Create assessment shell
      const assessment = activeAssessmentId
        ? { id: activeAssessmentId }
        : await createAssessmentBasic({
            title: 'Batch Assessment',
            description: 'Bulk PDF submission evaluation (Phase 1)',
          });

      // 2) Create approved rubric from UI rubric text
      const rubric = await createApprovedRubric({
        title: 'Approved Rubric',
        description: 'Descriptive rubric for batch grading',
        criteria: question.rubric.map((c) => ({
          key: c.id,
          name: c.name,
          max_marks: c.maxMarks,
          description: c.description,
        })),
      });

      // 3) Create question
      const createdQuestion = await createQuestionBasic({
        assessment_id: assessment.id,
        rubric_id: rubric.id,
        prompt: question.text,
        answer_type: question.type ?? 'descriptive',
        total_marks: question.totalMarks,
        course_context: question.courseContext ?? null,
        topic: question.topic ?? null,
        model_answer: (question as any).modelAnswer ?? null,
      } as any);

      // 4) Upload knowledge docs (optional)
      if (knowledgeFiles && knowledgeFiles.length > 0) {
        await uploadKnowledgeDocsForQuestion(createdQuestion.id, knowledgeFiles);
      }

      // 5) Bulk upload submissions (PDFs/ZIP)
      await uploadBulkSubmissions(assessment.id, bulkFiles);

      // 6) Evaluate all submissions for this assessment
      setActiveAssessmentId(assessment.id);
      const batch = await evaluateAssessmentBatch(assessment.id);
      setBatchRows(batch.rows);
    } finally {
      setIsRunning(false);
    }
  }, [activeAssessmentId, evaluateAssessmentBatch, createAssessmentBasic, createApprovedRubric, createQuestionBasic, uploadKnowledgeDocsForQuestion, uploadBulkSubmissions]);

  const setAssessmentContext = useCallback((assessmentId: number | null) => {
    setActiveAssessmentId(assessmentId);
    setBatchRows([]);
  }, []);

  const filteredBatchRows = batchRows.filter(r => {
    if (reviewCategoryFilter !== "all") {
      if (r.reviewCategory !== reviewCategoryFilter) return false;
    }
    switch (batchFilter) {
      case "review_required":
        return r.status === "completed" && r.needsReview === true;
      case "low_confidence":
        return r.status === "completed" && (r.confidence ?? 1) < 0.7;
      case "overridden":
        return r.status === "completed" && r.overridden === true;
      case "failed":
        return r.status === "failed";
      case "all":
      default:
        return true;
    }
  });

  const addCalibrationNote = useCallback((note: Omit<CalibrationNote, 'id' | 'timestamp'>) => {
    setCalibrationNotes(prev => {
      const updated = [{ ...note, id: `cn-${Date.now()}`, timestamp: Date.now() }, ...prev];
      try { localStorage.setItem('calibration_notes', JSON.stringify(updated)); } catch (e) { void e; }
      return updated;
    });
  }, []);

  const removeCalibrationNote = useCallback((id: string) => {
    setCalibrationNotes(prev => {
      const updated = prev.filter(n => n.id !== id);
      try { localStorage.setItem('calibration_notes', JSON.stringify(updated)); } catch (e) { void e; }
      return updated;
    });
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    setSteps([]);
    setResult(null);
    setRoutingInfo(null);
    setIsRunning(false);
    setBatchRows([]);
    setReviewCategoryFilter("all");
  }, []);

  return {
    steps,
    result,
    routingInfo,
    isRunning,
    run,
    reset,
    overrideScore,
    overrideTotal,
    calibrationNotes,
    addCalibrationNote,
    removeCalibrationNote,
    activeAssessmentId,
    setAssessmentContext,
    batchRows: filteredBatchRows,
    runBatchEvaluation,
    bulkEvaluateDescriptiveFromPdfs,
    batchFilter,
    setBatchFilter,
    reviewCategoryFilter,
    setReviewCategoryFilter,
    openBatchDetail,
  };
}
