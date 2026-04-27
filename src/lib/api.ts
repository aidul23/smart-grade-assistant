import type {
  BatchEvaluationRow,
  EvaluationResult,
  ExamQuestion,
  OverrideAuditRecord,
  RubricCriterion,
  StudentAnswer,
} from "@/types/exam";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export interface CourseItem {
  id: number;
  title: string;
  code?: string | null;
  description?: string | null;
}

export interface EvaluationItem {
  id: number;
  course_id?: number | null;
  title: string;
  description?: string | null;
}

export interface ParsedQuestionItem {
  index: number;
  text: string;
  marks?: number | null;
}

export type QuestionType = "descriptive" | "short_answer" | "coding";

export interface ParseQuestionDocumentResult {
  source_name: string;
  source_type: string;
  status: string;
  parsed_questions: ParsedQuestionItem[];
  extracted_preview: string;
}

async function jsonRequest<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  const text = await res.text();
  const maybeJson = text ? (() => { try { return JSON.parse(text); } catch { return null; } })() : null;

  if (!res.ok) {
    const detail = maybeJson?.detail ?? maybeJson ?? text;
    throw new Error(typeof detail === "string" ? detail : "Request failed");
  }

  return maybeJson as T;
}

async function uploadFileRequest<T>(path: string, formData: FormData): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    body: formData,
  });
  const text = await res.text();
  const maybeJson = text ? (() => { try { return JSON.parse(text); } catch { return null; } })() : null;
  if (!res.ok) {
    const detail = maybeJson?.detail ?? maybeJson ?? text;
    throw new Error(typeof detail === "string" ? detail : "Upload failed");
  }
  return maybeJson as T;
}

export async function parseQuestionDocument(file: File, questionType: QuestionType): Promise<ParseQuestionDocumentResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("question_type", questionType);
  return uploadFileRequest<ParseQuestionDocumentResult>("/questions/parse-document", form);
}

export async function evaluateDescriptiveViaBackend(
  question: ExamQuestion,
  answer: StudentAnswer,
  existingAssessmentId?: number | null,
  knowledgeFiles?: File[],
): Promise<{ evaluation: EvaluationResult; assessmentId: number }> {
  const assessment = existingAssessmentId
    ? { id: existingAssessmentId }
    : await jsonRequest<{ id: number }>(
        "/assessments",
        {
          method: "POST",
          body: JSON.stringify({
            title: "MVP Assessment",
            description: "Descriptive evaluation (MVP)",
          }),
        },
      );

  const rubric = await jsonRequest<{ id: number }>(
    "/rubrics",
    {
      method: "POST",
      body: JSON.stringify({
        title: "MVP Rubric",
        description: "Rubric criteria",
        criteria: question.rubric.map((c) => ({
          key: c.id,
          name: c.name,
          max_marks: c.maxMarks,
          description: c.description,
        })),
      }),
    },
  );

  const createdQuestion = await jsonRequest<{ id: number }>(
    "/questions",
    {
      method: "POST",
      body: JSON.stringify({
        assessment_id: assessment.id,
        rubric_id: rubric.id,
        prompt: question.text,
        answer_type: "descriptive",
        total_marks: question.totalMarks,
        course_context: question.courseContext ?? null,
        topic: question.topic ?? null,
      }),
    },
  );

  if (knowledgeFiles && knowledgeFiles.length > 0) {
    for (const file of knowledgeFiles) {
      const form = new FormData();
      form.append("file", file);
      await uploadFileRequest(`/questions/${createdQuestion.id}/knowledge-documents`, form);
    }
  }

  const submission = await jsonRequest<{ id: number; answers: Array<{ id: number }> }>(
    "/submissions",
    {
      method: "POST",
      body: JSON.stringify({
        assessment_id: assessment.id,
        student_name: answer.studentName,
        answers: [
          {
            question_id: createdQuestion.id,
            answer_text: answer.text,
          },
        ],
      }),
    },
  );

  const submissionAnswerId = submission.answers[0]?.id;
  if (!submissionAnswerId) throw new Error("Missing submission answer id");

  const evaluation = await jsonRequest<EvaluationResult>("/evaluations/descriptive", {
    method: "POST",
    body: JSON.stringify({ submission_answer_id: submissionAnswerId }),
  });
  return { evaluation, assessmentId: assessment.id };
}

export async function evaluateAssessmentBatch(assessmentId: number): Promise<{ assessmentId: number; rows: BatchEvaluationRow[] }> {
  return jsonRequest<{ assessmentId: number; rows: BatchEvaluationRow[] }>(
    `/assessments/${assessmentId}/batch-evaluate`,
    { method: "POST" },
  );
}

export async function fetchBatchResults(assessmentId: number): Promise<{ assessmentId: number; rows: BatchEvaluationRow[] }> {
  return jsonRequest<{ assessmentId: number; rows: BatchEvaluationRow[] }>(
    `/assessments/${assessmentId}/batch-results`,
    { method: "GET" },
  );
}

export async function fetchEvaluationById(evaluationId: number): Promise<EvaluationResult> {
  return jsonRequest<EvaluationResult>(`/evaluations/${evaluationId}`, { method: "GET" });
}

export async function createAssessmentBasic(payload: { title: string; description?: string; courseId?: number | null }): Promise<{ id: number }> {
  return jsonRequest<{ id: number }>(
    "/assessments",
    {
      method: "POST",
      body: JSON.stringify({
        course_id: payload.courseId ?? null,
        title: payload.title,
        description: payload.description ?? "",
      }),
    },
  );
}

export async function createCourse(payload: {
  title: string;
  code?: string;
  description?: string;
}): Promise<CourseItem> {
  return jsonRequest<CourseItem>("/courses", {
    method: "POST",
    body: JSON.stringify({
      title: payload.title,
      code: payload.code ?? null,
      description: payload.description ?? null,
    }),
  });
}

export async function listCourses(): Promise<CourseItem[]> {
  return jsonRequest<CourseItem[]>("/courses", { method: "GET" });
}

export async function updateCourse(payload: {
  id: number;
  title?: string;
  code?: string | null;
  description?: string | null;
}): Promise<CourseItem> {
  return jsonRequest<CourseItem>(`/courses/${payload.id}`, {
    method: "PUT",
    body: JSON.stringify({
      title: payload.title,
      code: payload.code ?? null,
      description: payload.description ?? null,
    }),
  });
}

export async function deleteCourse(courseId: number): Promise<{ deleted: number }> {
  return jsonRequest<{ deleted: number }>(`/courses/${courseId}`, { method: "DELETE" });
}

export async function createEvaluation(payload: {
  courseId: number;
  title: string;
  description?: string;
}): Promise<EvaluationItem> {
  return jsonRequest<EvaluationItem>("/assessments", {
    method: "POST",
    body: JSON.stringify({
      course_id: payload.courseId,
      title: payload.title,
      description: payload.description ?? null,
    }),
  });
}

export async function listEvaluationsByCourse(courseId: number): Promise<EvaluationItem[]> {
  return jsonRequest<EvaluationItem[]>(`/assessments?course_id=${courseId}`, { method: "GET" });
}

export async function updateEvaluation(payload: {
  id: number;
  title?: string;
  description?: string | null;
  courseId?: number | null;
}): Promise<EvaluationItem> {
  return jsonRequest<EvaluationItem>(`/assessments/${payload.id}`, {
    method: "PUT",
    body: JSON.stringify({
      course_id: payload.courseId ?? null,
      title: payload.title,
      description: payload.description ?? null,
    }),
  });
}

export async function deleteEvaluation(evaluationId: number): Promise<{ deleted: number }> {
  return jsonRequest<{ deleted: number }>(`/assessments/${evaluationId}`, { method: "DELETE" });
}

export async function createApprovedRubric(payload: {
  title: string;
  description?: string;
  criteria: Array<{ key: string; name: string; max_marks: number; description: string }>;
}): Promise<{ id: number }> {
  return jsonRequest<{ id: number }>(
    "/rubrics",
    {
      method: "POST",
      body: JSON.stringify({
        title: payload.title,
        description: payload.description ?? "",
        status: "approved",
        criteria: payload.criteria.map((c) => ({
          key: c.key,
          name: c.name,
          max_marks: c.max_marks,
          description: c.description,
          keywords_expected: [],
          partial_credit_rules: [],
        })),
      }),
    },
  );
}

export async function createQuestionBasic(payload: {
  assessment_id: number;
  rubric_id: number;
  prompt: string;
  answer_type: "descriptive" | "short_answer" | "coding" | "mcq" | "numerical";
  total_marks: number;
  course_context?: string | null;
  topic?: string | null;
  model_answer?: string | null;
}): Promise<{ id: number }> {
  return jsonRequest<{ id: number }>(
    "/questions",
    {
      method: "POST",
      body: JSON.stringify({
        assessment_id: payload.assessment_id,
        rubric_id: payload.rubric_id,
        prompt: payload.prompt,
        answer_type: payload.answer_type,
        total_marks: payload.total_marks,
        course_context: payload.course_context ?? null,
        topic: payload.topic ?? null,
        model_answer: payload.model_answer ?? null,
      }),
    },
  );
}

export async function uploadKnowledgeDocsForQuestion(questionId: number, files: File[]): Promise<void> {
  for (const file of files) {
    const form = new FormData();
    form.append("file", file);
    await uploadFileRequest(`/questions/${questionId}/knowledge-documents`, form);
  }
}

export async function uploadBulkSubmissions(assessmentId: number, files: File[]): Promise<{ assessmentId: number }> {
  const form = new FormData();
  for (const f of files) {
    form.append("files", f);
  }
  return uploadFileRequest(`/assessments/${assessmentId}/bulk-upload-submissions`, form);
}

export interface GeneratedRubricCriterion {
  name: string;
  description: string;
  max_marks: number;
  keywords_expected: string[];
  partial_credit_rules: string[];
}

export interface GeneratedRubricDraft {
  status: "draft" | "approved" | "instructor-edited" | string;
  criteria: GeneratedRubricCriterion[];
}

export async function createQuestionAndGenerateRubric(params: {
  questionText: string;
  parsedQuestions?: string[];
  answerType?: QuestionType;
  teacherInstruction?: string;
  courseContext?: string;
  modelAnswer?: string;
  totalMarks?: number;
}): Promise<{ questionId: number; rubricDraft: GeneratedRubricDraft }> {
  const assessment = await jsonRequest<{ id: number }>(
    "/assessments",
    { method: "POST", body: JSON.stringify({ title: "Rubric Draft Assessment", description: "Auto-created for rubric drafting" }) },
  );

  const rubric = await jsonRequest<{ id: number }>(
    "/rubrics",
    { method: "POST", body: JSON.stringify({ title: "Draft Rubric", description: "Draft", status: "draft", criteria: [] }) },
  );

  const question = await jsonRequest<{ id: number }>(
    "/questions",
    {
      method: "POST",
      body: JSON.stringify({
        assessment_id: assessment.id,
        rubric_id: rubric.id,
        prompt: params.questionText,
        answer_type: params.answerType ?? "descriptive",
        total_marks: params.totalMarks ?? 10,
        course_context: params.courseContext ?? null,
        model_answer: params.modelAnswer ?? null,
      }),
    },
  );

  const draft = await jsonRequest<GeneratedRubricDraft>(
    `/questions/${question.id}/generate-rubric`,
    {
      method: "POST",
      body: JSON.stringify({
        question_text: params.questionText,
        parsed_questions: params.parsedQuestions ?? [],
        teacher_instruction: params.teacherInstruction ?? null,
        course_context: params.courseContext ?? null,
        model_answer: params.modelAnswer ?? null,
        total_marks: params.totalMarks ?? 10,
      }),
    },
  );
  return { questionId: question.id, rubricDraft: draft };
}

export async function approveQuestionRubric(
  questionId: number,
  criteria: GeneratedRubricCriterion[],
): Promise<GeneratedRubricDraft> {
  return jsonRequest<GeneratedRubricDraft>(
    `/questions/${questionId}/approve-rubric`,
    {
      method: "PUT",
      body: JSON.stringify({ criteria, status: "approved" }),
    },
  );
}

export async function generateRubricFromQuestion(params: {
  questionText: string;
  courseContext?: string;
  topic?: string;
  answerType?: "descriptive" | "short_answer" | "coding";
  maxCriteria?: number;
}): Promise<{ title: string; description: string; criteria: Array<{ key: string; name: string; max_marks: number; description: string }>; needs_instructor_approval: boolean }> {
  return jsonRequest("/rubrics/generate", {
    method: "POST",
    body: JSON.stringify({
      question_text: params.questionText,
      course_context: params.courseContext ?? null,
      topic: params.topic ?? null,
      answer_type: params.answerType ?? "descriptive",
      max_criteria: params.maxCriteria ?? 4,
    }),
  });
}

export async function approveGeneratedRubric(payload: {
  title: string;
  description?: string;
  criteria: RubricCriterion[];
}): Promise<{ id: number }> {
  return jsonRequest("/rubrics/approve", {
    method: "POST",
    body: JSON.stringify({
      title: payload.title,
      description: payload.description ?? "",
      criteria: payload.criteria.map((c, i) => ({
        key: c.id || `c${i + 1}`,
        name: c.name,
        max_marks: c.maxMarks,
        description: c.description,
      })),
    }),
  });
}

export async function createOverrideAudit(payload: {
  evaluationId: number;
  scope: "criterion" | "total";
  criterionId?: number;
  criterionKey?: string;
  originalMarks: number;
  newMarks: number;
  reason: string;
}): Promise<OverrideAuditRecord> {
  return jsonRequest("/evaluations/overrides", {
    method: "POST",
    body: JSON.stringify({
      evaluation_id: payload.evaluationId,
      override_scope: payload.scope,
      criterion_id: payload.criterionId ?? null,
      criterion_key: payload.criterionKey ?? null,
      original_marks: payload.originalMarks,
      new_marks: payload.newMarks,
      override_reason: payload.reason,
    }),
  });
}

export async function listOverrideAudit(evaluationId: number): Promise<OverrideAuditRecord[]> {
  return jsonRequest(`/evaluations/${evaluationId}/overrides`, { method: "GET" });
}

