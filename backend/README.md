# smart-grade-assistant (backend MVP)

## Local dev (SQLite)

1. Install deps:
   ```bash
   python -m pip install -r requirements.txt
   ```
2. Run the API:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

## OpenAI Rubric Generation (optional)

Set in backend env:

```bash
export OPENAI_API_KEY="your_key_here"
export OPENAI_MODEL="gpt-4o-mini"
```

When `OPENAI_API_KEY` is present, `POST /rubrics/generate` uses OpenAI to create structured rubric JSON.
If missing/failing, the API falls back to deterministic rubric generation.

## Endpoints

### CRUD
- `POST /assessments`
- `GET /assessments`
- `GET /assessments/{assessment_id}`
- `PUT /assessments/{assessment_id}`
- `DELETE /assessments/{assessment_id}`

- `POST /questions`
- `GET /questions`
- `GET /questions/{question_id}`
- `PUT /questions/{question_id}`
- `DELETE /questions/{question_id}`

- `POST /rubrics` (includes rubric criteria)
- `POST /rubrics/generate` (LLM-backed with deterministic fallback)
- `POST /rubrics/approve` (instructor-approved rubric persistence)
- `GET /rubrics`
- `GET /rubrics/{rubric_id}`
- `PUT /rubrics/{rubric_id}` (replaces criteria for MVP)
- `DELETE /rubrics/{rubric_id}`

- `POST /submissions` (includes answers)
- `GET /submissions`
- `GET /submissions/{submission_id}`
- `PUT /submissions/{submission_id}` (replaces answers for MVP)
- `DELETE /submissions/{submission_id}`

### Evaluation (descriptive only)
- `POST /evaluations/descriptive`
  - body: `{ "submission_answer_id": number }`
  - Loads `SubmissionAnswer -> Question -> Rubric + RubricCriterion`
  - Writes `Evaluation`, `CriterionEvaluation`, and `MemoryNote` rows to SQLite

