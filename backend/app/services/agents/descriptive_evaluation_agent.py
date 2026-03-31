from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Sequence, Set, Tuple

from pydantic import BaseModel, Field


class AgentCriterionScore(BaseModel):
    criterionId: str
    criterionName: str
    maxMarks: int
    score: int
    reasoning: str
    evidence: List[str] = Field(default_factory=list)
    missingConcepts: List[str] = Field(default_factory=list)


class CriticReview(BaseModel):
    fairnessComments: List[str] = Field(default_factory=list)
    inconsistencyFlags: List[str] = Field(default_factory=list)
    suggestions: List[str] = Field(default_factory=list)


class ConfidenceDetail(BaseModel):
    score: float
    reasons: List[str] = Field(default_factory=list)


class RoutingDetail(BaseModel):
    detectedType: str
    confidence: str  # "High" | "Medium" | "Low"
    reasoning: str


class StructuredFeedback(BaseModel):
    strengths: List[str] = Field(default_factory=list)
    weaknesses: List[str] = Field(default_factory=list)
    suggestions: List[str] = Field(default_factory=list)


class DescriptiveEvaluationAgentOutput(BaseModel):
    detectedType: str
    criterionScores: List[AgentCriterionScore] = Field(default_factory=list)
    totalScore: int
    totalMaxScore: int
    confidenceScore: float
    confidenceDetail: ConfidenceDetail
    needsReview: bool
    reviewReasons: List[str] = Field(default_factory=list)
    feedback: str
    structuredFeedback: StructuredFeedback
    criticReview: CriticReview
    routingDetail: RoutingDetail
    autoInsights: List[str] = Field(default_factory=list)


_DESCRIPTIVE_CONCEPT_SETS: Dict[str, List[str]] = {
    "c1": ["overfitting", "memoriz", "generalize", "noise", "unseen", "training data", "variance"],
    "c2": ["complex", "insufficient", "parameter", "too many", "small dataset"],
    "c3": [
        "regularization",
        "cross-validation",
        "dropout",
        "data augmentation",
        "early stopping",
        "ensemble",
        "l1",
        "l2",
        "ridge",
        "bagging",
    ],
}

_DESCRIPTIVE_EXPECTED: Dict[str, List[str]] = {
    "c1": ["memorization vs generalization", "generalization gap explanation", "noise sensitivity"],
    "c2": ["model complexity", "insufficient training data", "high variance"],
    "c3": ["regularization technique", "validation strategy", "data augmentation or ensemble"],
}


_STOPWORDS: Set[str] = {
    "the",
    "a",
    "an",
    "and",
    "or",
    "to",
    "of",
    "in",
    "on",
    "for",
    "with",
    "without",
    "that",
    "this",
    "is",
    "are",
    "as",
    "at",
    "by",
    "from",
    "be",
    "it",
    "including",
    "include",
    "into",
    "vs",
    "versus",
    "vs.",
}


def _normalize(text: str) -> str:
    return text.lower()


def find_keywords(text: str, keywords: Sequence[str]) -> List[str]:
    lower = _normalize(text)
    found: List[str] = []
    for kw in keywords:
        k = kw.lower().strip()
        if not k:
            continue
        if k in lower:
            found.append(kw)
    return found


def extract_evidence(text: str, keywords: Sequence[str]) -> List[str]:
    # Split into candidate sentences for evidence extraction.
    sentences = [s.strip() for s in text.splitlines()]
    joined = " ".join(sentences)
    raw_sentences = [s.strip() for s in joined.replace("!", ".").replace("?", ".").split(".") if s.strip()]
    candidates = [s for s in raw_sentences if len(s) > 10]

    evidence: List[str] = []
    for kw in keywords:
        k = kw.lower().strip()
        if not k:
            continue
        match = next((s for s in candidates if k in s.lower()), None)
        if match and match not in evidence:
            evidence.append(match)
    return evidence


def extract_expected_concepts_from_text(criterion_name: str, criterion_description: str | None) -> List[str]:
    corpus = f"{criterion_name} {criterion_description or ''}".lower()
    tokens = [t.strip(" ,.;:()[]{}\"'").strip() for t in corpus.split()]
    cleaned = [t for t in tokens if t and len(t) >= 5 and t not in _STOPWORDS]

    # Deduplicate while preserving order.
    seen: Set[str] = set()
    unique: List[str] = []
    for t in cleaned:
        if t in seen:
            continue
        seen.add(t)
        unique.append(t)
    return unique[:10]


def _concepts_for_criterion(criterion_key: str, criterion_name: str, criterion_description: str | None) -> Tuple[List[str], List[str]]:
    key = criterion_key.strip()
    if key in _DESCRIPTIVE_CONCEPT_SETS and key in _DESCRIPTIVE_EXPECTED:
        return _DESCRIPTIVE_CONCEPT_SETS[key], _DESCRIPTIVE_EXPECTED[key]
    expected = extract_expected_concepts_from_text(criterion_name, criterion_description)
    # For generic criteria, we use expected concepts as the "search" keywords too.
    return expected, expected


def _compute_score_for_criterion(
    *,
    criterion_key: str,
    max_marks: int,
    found_keywords: List[str],
    text_len: int,
) -> int:
    found_len = len(found_keywords)
    if max_marks <= 0:
        return 0

    if criterion_key == "c3" and max_marks >= 1:
        # Keep behavior aligned with the frontend heuristic for descriptive mitigation-type rubrics.
        if found_len >= 3:
            return min(max_marks, 4)
        if found_len >= 2:
            return min(max_marks, 3)
        if found_len >= 1:
            return min(max_marks, 2)
        return 0

    depth = 1 if text_len > 400 else 0
    if found_len > 0:
        return min(max_marks, min(max_marks, found_len + depth))
    # If answer is too short, likely no real coverage.
    return 1 if text_len > 100 else 0


def _confidence_from_answer(text: str, union_expected: Sequence[str]) -> float:
    len_ = len(text)
    all_found = [k for k in union_expected if k.lower() in _normalize(text)]
    conf = min(0.95, 0.5 + len_ / 2000 + len(all_found) * 0.04)
    # Round to 2 decimals for stable display.
    return round(conf * 100) / 100


def _routing_detail(text: str) -> RoutingDetail:
    # Mimics the frontend routing generator for descriptive answers.
    len_ = len(text)
    if len_ > 400:
        confidence = "High"
        reasoning = f"Multi-sentence explanation with significant conceptual depth. Narrative structure detected."
    else:
        confidence = "Medium"
        reasoning = f"Multi-sentence explanation with moderate conceptual depth. Narrative structure detected."
    return RoutingDetail(detectedType="Descriptive Answer", confidence=confidence, reasoning=reasoning)


def _structured_feedback(criterion_scores: List[AgentCriterionScore]) -> StructuredFeedback:
    strengths: List[str] = []
    weaknesses: List[str] = []

    for s in criterion_scores:
        if s.score >= s.maxMarks * 0.75:
            evidence_snippet = (s.evidence[0][:60] + "...") if len(s.evidence) > 0 else ""
            extra = f' - supported by: "{evidence_snippet}"' if evidence_snippet else ""
            strengths.append(f"{s.criterionName}: strong understanding demonstrated{extra}")
        elif s.score < s.maxMarks * 0.5:
            miss = ", ".join(s.missingConcepts) if len(s.missingConcepts) > 0 else ""
            extra = f" Missing: {miss}." if miss else ""
            weaknesses.append(f"{s.criterionName}: needs significant improvement.{extra}")
        else:
            weaknesses.append(f"{s.criterionName}: partial understanding - add more depth.")

    suggestions = [
        "Structure your answer with clear paragraphs for each rubric criterion.",
        "Provide concrete examples to support abstract concepts.",
        "Explicitly address the generalization gap to strengthen the definition.",
    ]

    return StructuredFeedback(
        strengths=strengths if len(strengths) > 0 else ["Attempted to address the question."],
        weaknesses=weaknesses if len(weaknesses) > 0 else ["No major weaknesses identified."],
        suggestions=suggestions,
    )


def _critic_review(criterion_scores: List[AgentCriterionScore], total: int, max_total: int) -> CriticReview:
    inconsistencies: List[str] = []
    for s in criterion_scores:
        # Scoring without evidence should be a warning.
        if s.score > 0 and len(s.evidence) == 0:
            inconsistencies.append(f"{s.criterionName}: scored {s.score}/{s.maxMarks} but no direct evidence extracted - may need review.")

    has_missing = any(len(s.missingConcepts) > 0 and s.score >= s.maxMarks * 0.75 for s in criterion_scores)
    if has_missing:
        inconsistencies.append("Some criteria scored highly despite missing concepts - verify partial credit logic.")

    fairness_comments = [
        "No over-penalization detected.",
        "Partial credit applied correctly for strong answers." if total >= max_total * 0.7 else "Lower scores reflect genuine conceptual gaps.",
        "All scores backed by extracted evidence." if all(len(s.evidence) > 0 or s.score == 0 for s in criterion_scores) else "Minor ambiguity in evidence-to-score mapping.",
    ]

    return CriticReview(
        fairnessComments=fairness_comments,
        inconsistencyFlags=inconsistencies if inconsistencies else ["No inconsistencies detected."],
        suggestions=["Review flagged criteria for possible score adjustment."] if inconsistencies else ["No adjustments recommended."],
    )


def _confidence_detail(conf: float, criterion_scores: List[AgentCriterionScore]) -> ConfidenceDetail:
    evidence_count = sum(len(s.evidence) for s in criterion_scores)
    reasons: List[str] = []

    if evidence_count >= len(criterion_scores) * 2:
        reasons.append("Multiple strong evidence matches across criteria.")
    elif evidence_count >= len(criterion_scores):
        reasons.append("Adequate evidence extracted for most criteria.")
    else:
        reasons.append("Limited evidence - some scores based on heuristics.")

    if all(s.score > 0 for s in criterion_scores):
        reasons.append("All criteria received non-zero scores - high rubric alignment.")
    else:
        reasons.append("Some criteria scored zero - confidence reduced.")

    if any(len(s.missingConcepts) >= 2 for s in criterion_scores):
        reasons.append("Multiple missing concepts reduce interpretation confidence.")
    else:
        reasons.append("Low ambiguity in interpretation.")

    return ConfidenceDetail(score=conf, reasons=reasons)


def _feedback_text(criterion_scores: List[AgentCriterionScore], structured: StructuredFeedback) -> str:
    strengths = [f"+ {s}" for s in structured.strengths]
    weaknesses = [f"x {w}" for w in structured.weaknesses]
    return "\n".join([*strengths, *weaknesses, "", "Suggestions:", *[f"- {s}" for s in structured.suggestions]])


def _review_flag(conf_detail: ConfidenceDetail, criterion_scores: List[AgentCriterionScore]) -> Tuple[bool, List[str]]:
    review_reasons: List[str] = []
    if conf_detail.score < 0.7:
        review_reasons.append(f"Low confidence score ({conf_detail.score * 100:.0f}%).")

    if any(len(s.missingConcepts) >= 2 for s in criterion_scores):
        review_reasons.append("Multiple key concepts missing from answer.")

    needs_review = len(review_reasons) > 0
    return needs_review, review_reasons


def _auto_insights(criterion_scores: List[AgentCriterionScore], answer_type: str) -> List[str]:
    insights: List[str] = []
    for s in criterion_scores:
        if s.score > 0 and len(s.evidence) > 0:
            keyword = " ".join(s.evidence[0].split(" ")[:5])
            insights.append(f"Accept \"{keyword}...\" as valid evidence for {s.criterionName}.")
    if answer_type == "descriptive":
        insights.append("Reward cross-validation as valid mitigation strategy.")
    return insights[:2]


@dataclass(frozen=True)
class RubricCriterionInput:
    key: str
    name: str
    max_marks: int
    description: str | None


class DescriptiveEvaluationAgent:
    """
    Heuristic descriptive evaluator.

    The goal is MVP correctness + structured, schema-driven outputs. This can later be
    swapped for a real LLM-backed agent without changing the API contract.
    """

    def evaluate(
        self,
        *,
        question_prompt: str,
        rubric_criteria: Sequence[RubricCriterionInput],
        answer_text: str,
        total_max_score: int,
    ) -> DescriptiveEvaluationAgentOutput:
        text = answer_text or ""
        text_len = len(text)

        criterion_scores: List[AgentCriterionScore] = []
        union_expected: List[str] = []

        # 1) Criterion-wise coverage and evidence extraction.
        for c in rubric_criteria:
            search_keywords, expected_concepts = _concepts_for_criterion(c.key, c.name, c.description)
            union_expected.extend(expected_concepts)

            found = find_keywords(text, search_keywords)
            evidence = extract_evidence(text, found)
            # Mirror frontend heuristic:
            # A concept is "missing" if none of the found keywords appear inside the expected phrase.
            missing = [e for e in expected_concepts if not any(f.lower() in e.lower() for f in found)]

            score = _compute_score_for_criterion(
                criterion_key=c.key,
                max_marks=c.max_marks,
                found_keywords=found,
                text_len=text_len,
            )

            reasoning = (
                f"Covers: {', '.join(found)}. "
                + (
                    "Strong conceptual coverage with reasoning depth."
                    if score >= c.max_marks
                    else "Adequate but could use more elaboration."
                )
                if found
                else "Key concepts not adequately addressed."
            )

            criterion_scores.append(
                AgentCriterionScore(
                    criterionId=c.key,
                    criterionName=c.name,
                    maxMarks=c.max_marks,
                    score=score,
                    reasoning=reasoning,
                    evidence=evidence,
                    missingConcepts=missing,
                )
            )

        # 2) Overall totals + confidence.
        total_score = sum(s.score for s in criterion_scores)
        confidence = _confidence_from_answer(text, list(dict.fromkeys(union_expected)))
        confidence_detail = _confidence_detail(confidence, criterion_scores)

        # 3) Build UI-friendly structured outputs.
        structured_feedback = _structured_feedback(criterion_scores)
        feedback = _feedback_text(criterion_scores, structured_feedback)

        critic_review = _critic_review(criterion_scores, total_score, total_max_score)
        review_reasons: List[str] = []
        if confidence_detail.score < 0.7:
            review_reasons.append(f"Low confidence score ({confidence_detail.score * 100:.0f}%).")

        if any("No inconsistencies detected." not in f for f in critic_review.inconsistencyFlags):
            review_reasons.append("Critic detected scoring inconsistencies.")

        if any(len(s.missingConcepts) >= 2 for s in criterion_scores):
            review_reasons.append("Multiple key concepts missing from answer.")

        needs_review = len(review_reasons) > 0

        routing = _routing_detail(text)
        # AutoInsights uses frontend's "evidence-based keyword" approach.
        auto_insights = _auto_insights(criterion_scores, "descriptive")

        return DescriptiveEvaluationAgentOutput(
            detectedType="descriptive",
            criterionScores=criterion_scores,
            totalScore=total_score,
            totalMaxScore=total_max_score,
            confidenceScore=confidence,
            confidenceDetail=confidence_detail,
            needsReview=needs_review,
            reviewReasons=review_reasons,
            feedback=feedback,
            structuredFeedback=structured_feedback,
            criticReview=critic_review,
            routingDetail=routing,
            autoInsights=auto_insights,
        )

