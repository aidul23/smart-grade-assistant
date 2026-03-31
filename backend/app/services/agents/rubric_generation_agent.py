from __future__ import annotations

import json
import logging
from typing import List, Optional

from app.core.config import get_settings
from app.schemas.evaluations import RubricGenerateResponse, RubricGeneratedCriterion

logger = logging.getLogger(__name__)


def _extract_topic(question_text: str, topic: Optional[str]) -> str:
    if topic and topic.strip():
        return topic.strip()
    compact = " ".join(question_text.split())[:60]
    return compact if compact else "Assessment Question"


def _deterministic_rubric(
    *,
    question_text: str,
    course_context: Optional[str],
    topic: Optional[str],
    teacher_instruction: Optional[str],
    answer_type: str,
    max_criteria: int,
) -> RubricGenerateResponse:
    """
    MVP rubric generation.
    This deterministic fallback is schema-driven and can later be replaced by an LLM.
    """
    _ = (course_context, question_text, teacher_instruction)
    criteria: List[RubricGeneratedCriterion]
    if answer_type == "descriptive":
        criteria = [
            RubricGeneratedCriterion(
                key="c1",
                name="Conceptual Accuracy",
                max_marks=4,
                description="Correct definition and precise explanation of key concepts.",
                keywords_expected=["definition", "key concept", "accurate terminology"],
                partial_credit_rules=["2/4 if concept is partially correct", "1/4 for vague but related mention"],
            ),
            RubricGeneratedCriterion(
                key="c2",
                name="Reasoning and Causality",
                max_marks=3,
                description="Explains why/how with logical cause-effect reasoning.",
                keywords_expected=["because", "cause", "effect", "reasoning"],
                partial_credit_rules=["2/3 for one clear causal chain", "1/3 for shallow reasoning"],
            ),
            RubricGeneratedCriterion(
                key="c3",
                name="Examples and Evidence",
                max_marks=3,
                description="Supports explanation with relevant examples or evidence.",
                keywords_expected=["example", "evidence", "application"],
                partial_credit_rules=["2/3 for one relevant example", "1/3 for generic example"],
            ),
        ]
    elif answer_type == "short_answer":
        criteria = [
            RubricGeneratedCriterion(key="c1", name="Correctness", max_marks=3, description="Accurate concise answer."),
            RubricGeneratedCriterion(key="c2", name="Terminology", max_marks=1, description="Uses correct technical terms.", keywords_expected=["term", "definition"], partial_credit_rules=["0.5/1 for partially correct term"]),
            RubricGeneratedCriterion(key="c3", name="Completeness", max_marks=1, description="Covers all required points.", keywords_expected=["all parts"], partial_credit_rules=["0.5/1 for missing one part"]),
        ]
    else:
        criteria = [
            RubricGeneratedCriterion(key="c1", name="Correctness", max_marks=4, description="Code or logic is correct.", keywords_expected=["correct output", "edge cases"], partial_credit_rules=["2/4 for partially correct logic"]),
            RubricGeneratedCriterion(key="c2", name="Efficiency", max_marks=3, description="Reasonable complexity and performance.", keywords_expected=["O(", "complexity"], partial_credit_rules=["2/3 if acceptable but suboptimal"]),
            RubricGeneratedCriterion(key="c3", name="Code Quality", max_marks=2, description="Readable, structured solution.", keywords_expected=["readable", "naming"], partial_credit_rules=["1/2 for readable but inconsistent style"]),
            RubricGeneratedCriterion(key="c4", name="Explanation", max_marks=1, description="Explains approach clearly.", keywords_expected=["approach"], partial_credit_rules=["0.5/1 for minimal explanation"]),
        ]

    criteria = criteria[: max(1, max_criteria)]
    return RubricGenerateResponse(
        title=f"Generated Rubric - {_extract_topic(question_text, topic)}",
        description="Auto-generated rubric. Instructor approval required.",
        criteria=criteria,
        needs_instructor_approval=True,
    )


def _parse_rubric_json(raw: str, max_criteria: int) -> Optional[RubricGenerateResponse]:
    try:
        payload = json.loads(raw)
    except Exception:
        return None

    if not isinstance(payload, dict):
        return None

    criteria_raw = payload.get("criteria", [])
    if not isinstance(criteria_raw, list):
        return None

    criteria: List[RubricGeneratedCriterion] = []
    for i, c in enumerate(criteria_raw[: max(1, max_criteria)]):
        if not isinstance(c, dict):
            continue
        key = str(c.get("key") or f"c{i+1}")
        name = str(c.get("name") or f"Criterion {i+1}")
        max_marks_val = c.get("max_marks", 1)
        try:
            max_marks = int(max_marks_val)
        except Exception:
            max_marks = 1
        description = str(c.get("description") or "")
        kws = c.get("keywords_expected", [])
        rules = c.get("partial_credit_rules", [])
        if not isinstance(kws, list):
            kws = []
        if not isinstance(rules, list):
            rules = []
        criteria.append(
            RubricGeneratedCriterion(
                key=key,
                name=name,
                max_marks=max(1, max_marks),
                description=description,
                keywords_expected=[str(x) for x in kws][:15],
                partial_credit_rules=[str(x) for x in rules][:15],
            )
        )

    if not criteria:
        return None

    title = str(payload.get("title") or "Generated Rubric")
    description = str(payload.get("description") or "Auto-generated rubric. Instructor approval required.")
    return RubricGenerateResponse(
        title=title,
        description=description,
        criteria=criteria,
        needs_instructor_approval=True,
    )


def _llm_rubric(
    *,
    question_text: str,
    course_context: Optional[str],
    topic: Optional[str],
    teacher_instruction: Optional[str],
    answer_type: str,
    max_criteria: int,
) -> Optional[RubricGenerateResponse]:
    settings = get_settings()
    if not settings.openai_api_key:
        return None

    try:
        from openai import OpenAI
    except Exception as e:
        logger.warning("OpenAI SDK unavailable; falling back deterministic rubric: %s", e)
        return None

    client = OpenAI(api_key=settings.openai_api_key)
    system_prompt = (
        "You are a strict rubric designer for grading. "
        "Return ONLY valid JSON with keys: title, description, criteria. "
        "criteria must be an array of objects: key, name, max_marks, description, keywords_expected, partial_credit_rules."
    )
    user_prompt = (
        f"Question: {question_text}\n"
        f"Course context: {course_context or 'N/A'}\n"
        f"Topic: {topic or 'N/A'}\n"
        f"Teacher instruction: {teacher_instruction or 'N/A'}\n"
        f"Answer type: {answer_type}\n"
        f"Maximum criteria count: {max_criteria}\n"
        "Design a clear grading rubric with concise criterion descriptions and explicit expected keywords and partial credit rules."
    )

    try:
        completion = client.chat.completions.create(
            model=settings.openai_model,
            temperature=0.2,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        content = completion.choices[0].message.content or ""
        parsed = _parse_rubric_json(content, max_criteria=max_criteria)
        if parsed:
            return parsed
    except Exception as e:
        logger.warning("OpenAI rubric generation failed; using deterministic fallback: %s", e)
        return None

    return None


def generate_structured_rubric(
    *,
    question_text: str,
    course_context: Optional[str],
    topic: Optional[str],
    teacher_instruction: Optional[str],
    answer_type: str,
    max_criteria: int,
) -> RubricGenerateResponse:
    llm = _llm_rubric(
        question_text=question_text,
        course_context=course_context,
        topic=topic,
        teacher_instruction=teacher_instruction,
        answer_type=answer_type,
        max_criteria=max_criteria,
    )
    if llm:
        return llm
    return _deterministic_rubric(
        question_text=question_text,
        course_context=course_context,
        topic=topic,
        teacher_instruction=teacher_instruction,
        answer_type=answer_type,
        max_criteria=max_criteria,
    )

