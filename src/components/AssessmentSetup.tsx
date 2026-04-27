import { useState } from 'react';
import { ExamQuestion } from '@/types/exam';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CircleHelp, Wand2, Upload } from 'lucide-react';
import {
  approveQuestionRubric,
  createQuestionAndGenerateRubric,
  GeneratedRubricCriterion,
  parseQuestionDocument,
  type QuestionType,
  type ParsedQuestionItem,
} from '@/lib/api';

interface Props {
  onBulkEvaluate?: (question: ExamQuestion, knowledgeFiles: File[], bulkFiles: File[]) => void;
  isRunning: boolean;
  courseContext?: string;
}

interface ParsedQuestionDraftItem {
  text: string;
  marks: number | null;
}

export function AssessmentSetup({ onBulkEvaluate, isRunning, courseContext }: Props) {
  const [selectedQuestionType, setSelectedQuestionType] = useState<QuestionType>('descriptive');
  const [questionText, setQuestionText] = useState('');
  const [rubricText, setRubricText] = useState('');
  const [isGeneratingRubric, setIsGeneratingRubric] = useState(false);
  const [modelAnswer, setModelAnswer] = useState('');
  const [teacherInstruction, setTeacherInstruction] = useState('');
  const [questionEntityId, setQuestionEntityId] = useState<number | null>(null);
  const [rubricDraftStatus, setRubricDraftStatus] = useState<'draft' | 'approved' | 'instructor-edited' | string>('draft');
  const [rubricDraftCriteria, setRubricDraftCriteria] = useState<GeneratedRubricCriterion[]>([]);
  const [isApprovingRubric, setIsApprovingRubric] = useState(false);
  const [knowledgeFiles, setKnowledgeFiles] = useState<File[]>([]);
  const [bulkFiles, setBulkFiles] = useState<File[]>([]);
  const [questionDocFileName, setQuestionDocFileName] = useState<string>('');
  const [isParsingQuestionDoc, setIsParsingQuestionDoc] = useState(false);
  const [questionParseStatus, setQuestionParseStatus] = useState<string>('');
  const [parsedQuestions, setParsedQuestions] = useState<ParsedQuestionItem[]>([]);
  const [parsedQuestionDrafts, setParsedQuestionDrafts] = useState<Record<number, ParsedQuestionDraftItem>>({});
  const [questionExtractPreview, setQuestionExtractPreview] = useState<string>('');

  const formatHints: Record<QuestionType, string> = {
    descriptive: `Q1: Explain underfitting and why it causes poor performance. (6 marks)
Q2: Explain two techniques to reduce underfitting. (8 marks)
Q3: A model has low train and low test accuracy. What next? (10 marks)`,
    short_answer: `Q1: Define bias-variance tradeoff in 2-3 lines. (3 marks)
Q2: What is regularization? (2 marks)
Q3: Name one use case of cross-validation. (2 marks)`,
    coding: `Q1: Write a function to reverse a linked list. (10 marks)
Input: head of singly linked list
Output: reversed head
Complexity target: O(n) time, O(1) space`,
  };

  const parseRubricText = (text: string) => {
    const lines = text
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);

    return lines.map((line, i) => {
      const m = line.match(/^(.*?)\s*\((\d+(?:\.\d+)?)m\)\s*:\s*(.*)$/);
      if (m) {
        return {
          id: `c${i + 1}`,
          name: m[1].trim(),
          maxMarks: Math.round(parseFloat(m[2])),
          description: m[3].trim(),
        };
      }
      return {
        id: `c${i + 1}`,
        name: line,
        maxMarks: 1,
        description: '',
      };
    });
  };

  const handleBulkEvaluate = () => {
    if (!onBulkEvaluate || bulkFiles.length === 0) return;
    const rubric = parseRubricText(rubricText);
    const parsedQuestionText = parsedQuestions
      .map((q) => `Q${q.index}: ${q.text}${q.marks && q.marks > 0 ? ` (${q.marks} marks)` : ''}`)
      .join('\n\n');
    const effectiveQuestionText = parsedQuestionText || questionText;
    const totalFromParsed = parsedQuestions.reduce((sum, q) => sum + (q.marks && q.marks > 0 ? q.marks : 0), 0);
    const effectiveTotalMarks = totalFromParsed > 0 ? totalFromParsed : 10;
    const effectiveCourseContext = courseContext?.trim() || '';
    const question: ExamQuestion = {
      id: `q-${Date.now()}`,
      text: effectiveQuestionText,
      rubric,
      type: selectedQuestionType,
      courseContext: effectiveCourseContext,
      totalMarks: effectiveTotalMarks,
    };
    onBulkEvaluate(question, knowledgeFiles, bulkFiles);
  };

  const handleGenerateRubric = async () => {
    setIsGeneratingRubric(true);
    try {
      const parsedQuestionTexts = parsedQuestions
        .map((q) => `Q${q.index}: ${q.text}${q.marks && q.marks > 0 ? ` (${q.marks} marks)` : ''}`)
        .filter(Boolean);
      const effectiveQuestionText = parsedQuestionTexts.join('\n\n') || questionText;
      const totalFromParsed = parsedQuestions.reduce((sum, q) => sum + (q.marks && q.marks > 0 ? q.marks : 0), 0);
      const effectiveCourseContext = courseContext?.trim() || '';
      const generated = await createQuestionAndGenerateRubric({
        questionText: effectiveQuestionText,
        parsedQuestions: parsedQuestionTexts,
        answerType: selectedQuestionType,
        teacherInstruction,
        courseContext: effectiveCourseContext,
        modelAnswer,
        totalMarks: totalFromParsed > 0 ? totalFromParsed : 10,
      });
      setQuestionEntityId(generated.questionId);
      setRubricDraftStatus(generated.rubricDraft.status);
      setRubricDraftCriteria(generated.rubricDraft.criteria);
      const formatted = generated.rubricDraft.criteria.map((c) => `${c.name} (${c.max_marks}m): ${c.description}`).join('\n');
      setRubricText(formatted);
    } finally {
      setIsGeneratingRubric(false);
    }
  };

  const handleQuestionDocUpload = async (file: File | null) => {
    if (!file) return;
    setQuestionDocFileName(file.name);
    setIsParsingQuestionDoc(true);
    setQuestionParseStatus('Parsing uploaded question document...');
    setParsedQuestions([]);
    setParsedQuestionDrafts({});
    setQuestionExtractPreview('');
    try {
      const parsed = await parseQuestionDocument(file, selectedQuestionType);
      setQuestionParseStatus(`Parsed ${parsed.parsed_questions.length} question(s) from ${parsed.source_name}.`);
      setParsedQuestions(parsed.parsed_questions);
      setQuestionExtractPreview(parsed.extracted_preview);
    } catch (err) {
      setQuestionParseStatus(err instanceof Error ? err.message : 'Failed to parse document.');
    } finally {
      setIsParsingQuestionDoc(false);
    }
  };

  const updateParsedQuestion = (index: number, patch: Partial<ParsedQuestionItem>) => {
    setParsedQuestions((prev) =>
      prev.map((q) =>
        q.index === index
          ? {
              ...q,
              ...patch,
            }
          : q,
      ),
    );
  };

  const getParsedDraft = (q: ParsedQuestionItem): ParsedQuestionDraftItem => {
    return parsedQuestionDrafts[q.index] ?? { text: q.text, marks: q.marks ?? null };
  };

  const updateParsedDraft = (index: number, patch: Partial<ParsedQuestionDraftItem>) => {
    setParsedQuestionDrafts((prev) => {
      const fromSource = parsedQuestions.find((q) => q.index === index);
      const current = prev[index] ?? {
        text: fromSource?.text ?? '',
        marks: fromSource?.marks ?? null,
      };
      return {
        ...prev,
        [index]: {
          ...current,
          ...patch,
        },
      };
    });
  };

  const saveParsedDraft = (index: number) => {
    const draft = parsedQuestionDrafts[index];
    if (!draft) return;
    updateParsedQuestion(index, {
      text: draft.text.trim() || `Q${index}`,
      marks: draft.marks ?? null,
    });
    setParsedQuestionDrafts((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const cancelParsedDraft = (index: number) => {
    setParsedQuestionDrafts((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const hasQuestionInput =
    parsedQuestions.length > 0 ||
    questionText.trim().length > 0;

  const updateDraftCriterion = (idx: number, patch: Partial<GeneratedRubricCriterion>) => {
    setRubricDraftStatus('instructor-edited');
    setRubricDraftCriteria(prev => prev.map((c, i) => i === idx ? { ...c, ...patch } : c));
  };

  const handleApproveRubric = async () => {
    if (!questionEntityId || rubricDraftCriteria.length === 0) return;
    setIsApprovingRubric(true);
    try {
      const approved = await approveQuestionRubric(questionEntityId, rubricDraftCriteria);
      setRubricDraftStatus(approved.status);
      setRubricDraftCriteria(approved.criteria);
      const formatted = approved.criteria.map((c) => `${c.name} (${c.max_marks}m): ${c.description}`).join('\n');
      setRubricText(formatted);
    } finally {
      setIsApprovingRubric(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Assessment Setup</h2>

      <Field label="Exam Question">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="w-52">
              <Select
                value={selectedQuestionType}
                onValueChange={(value) => setSelectedQuestionType(value as QuestionType)}
              >
                <SelectTrigger className="h-8 text-[11px]">
                  <SelectValue placeholder="Select question type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="descriptive">Descriptive</SelectItem>
                  <SelectItem value="short_answer">Short Answer</SelectItem>
                  <SelectItem value="coding">Coding</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-border bg-background text-muted-foreground hover:text-foreground"
                  aria-label="Question format help"
                >
                  <CircleHelp className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-[440px] p-3" align="start">
                <div className="space-y-2">
                  <p className="text-[11px] font-medium">
                    Recommended format ({selectedQuestionType.replace('_', ' ')})
                  </p>
                  <pre className="rounded border border-border bg-muted/30 p-2 text-[10px] leading-5 whitespace-pre-wrap">
                    {formatHints[selectedQuestionType]}
                  </pre>
                  <p className="text-[10px] text-muted-foreground">
                    Use <span className="font-mono">Q1:</span>, <span className="font-mono">Q2:</span> and include marks in each question line.
                  </p>
                </div>
              </PopoverContent>
            </Popover>
          </div>
          
          <input
            type="file"
            accept=".pdf,.docx,.txt,.md"
            onChange={(e) => void handleQuestionDocUpload(e.target.files?.[0] ?? null)}
            className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-[11px]"
          />
          {(questionDocFileName || questionParseStatus) && (
            <div className="rounded border border-border bg-secondary/30 px-2 py-1.5 text-[11px]">
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Upload className="w-3 h-3" />
                {questionDocFileName || 'Question document'}
              </p>
              <p className="mt-0.5 text-foreground/80">
                {isParsingQuestionDoc ? 'Parsing...' : questionParseStatus}
              </p>
            </div>
          )}
          {parsedQuestions.length > 0 && (
            <details className="rounded border border-border bg-card px-2 py-1.5">
              <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground">
                Questions ({parsedQuestions.length})
              </summary>
              <div className="mt-2 space-y-1.5">
                {parsedQuestions.map((q) => (
                  <details key={q.index} className="rounded border border-border px-2 py-1">
                    <summary className="cursor-pointer text-[11px]">
                      Q{q.index}{q.marks && q.marks > 0 ? ` (${q.marks}m)` : ''}
                    </summary>
                    {(() => {
                      const draft = getParsedDraft(q);
                      const hasChanges =
                        draft.text !== q.text ||
                        (draft.marks ?? null) !== (q.marks ?? null);
                      return (
                        <div className="mt-2 space-y-1.5">
                          <div className="grid grid-cols-5 gap-1.5 items-center">
                            <input
                              type="number"
                              min={1}
                              value={draft.marks && draft.marks > 0 ? draft.marks : ''}
                              onChange={(e) => {
                                const raw = e.target.value.trim();
                                const nextMarks = raw === '' ? null : Math.max(1, Number(raw));
                                updateParsedDraft(q.index, { marks: nextMarks });
                              }}
                              className="col-span-2 rounded border border-input bg-background px-2 py-1 text-[11px]"
                              placeholder="Marks"
                            />
                            <span className="col-span-3 text-[10px] text-muted-foreground">Marks for Q{q.index}</span>
                          </div>
                          <Textarea
                            value={draft.text}
                            onChange={(e) => updateParsedDraft(q.index, { text: e.target.value })}
                            className="min-h-[64px] text-[11px] resize-none"
                          />
                          <div className="flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => saveParsedDraft(q.index)}
                              disabled={!hasChanges}
                            >
                              Save Changes
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => cancelParsedDraft(q.index)}
                              disabled={!hasChanges}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      );
                    })()}
                  </details>
                ))}
                {questionExtractPreview && (
                  <details className="rounded border border-border px-2 py-1">
                    <summary className="cursor-pointer text-[11px] text-muted-foreground">Raw Extract Preview</summary>
                    <p className="text-[10px] text-foreground/70 mt-1 whitespace-pre-wrap">{questionExtractPreview}</p>
                  </details>
                )}
              </div>
            </details>
          )}
        </div>
      </Field>

      <Field label="Rubric">
        <p className="text-[10px] text-muted-foreground">
          Add teacher instruction below, then click Generate Rubric.
        </p>
        <Textarea
          value={teacherInstruction}
          onChange={e => setTeacherInstruction(e.target.value)}
          placeholder="Example: strict on conceptual accuracy, allow partial credit for strong reasoning, require at least one concrete example."
          className="min-h-[52px] text-sm resize-none"
        />
        <Textarea
          value={rubricText}
          onChange={e => setRubricText(e.target.value)}
          placeholder="Rubric starts empty. Generate it, or write manually (e.g., Conceptual Accuracy (4m): ...)"
          className="min-h-[64px] text-[11px] font-mono resize-none"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-1 w-full"
          disabled={isGeneratingRubric || isRunning || !hasQuestionInput}
          onClick={handleGenerateRubric}
        >
          <span className="flex items-center gap-2">
            <Wand2 className="w-3.5 h-3.5" />
            {isGeneratingRubric ? 'Generating rubric...' : 'Generate Rubric (Instructor can edit)'}
          </span>
        </Button>
      </Field>

      <Field label="Model Answer (optional)">
        <Textarea value={modelAnswer} onChange={e => setModelAnswer(e.target.value)}
          className="min-h-[48px] text-sm resize-none" />
      </Field>


      <Field label="Knowledge Docs (RAG context)" optional>
        <input
          type="file"
          multiple
          accept=".txt,.md,.csv,.json,.pdf,.docx"
          onChange={(e) => setKnowledgeFiles(Array.from(e.target.files ?? []))}
          className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-[11px]"
        />
        {knowledgeFiles.length > 0 && (
          <div className="mt-1 space-y-0.5">
            {knowledgeFiles.map((f, i) => (
              <p key={`${f.name}-${i}`} className="text-[10px] text-muted-foreground">- {f.name}</p>
            ))}
          </div>
        )}
      </Field>

      <Field label="Student Submissions (PDF/ZIP)" optional>
        <input
          type="file"
          multiple
          accept=".pdf,.zip"
          onChange={(e) => setBulkFiles(Array.from(e.target.files ?? []))}
          className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-[11px]"
        />
        {bulkFiles.length > 0 && (
          <div className="mt-1 space-y-0.5">
            {bulkFiles.map((f, i) => (
              <p key={`${f.name}-${i}`} className="text-[10px] text-muted-foreground">
                - {f.name}
              </p>
            ))}
          </div>
        )}
      </Field>

      <Button
        onClick={handleBulkEvaluate}
        disabled={isRunning || bulkFiles.length === 0}
        size="default"
        className="w-full mt-1"
        variant="secondary"
      >
        Upload & Evaluate Batch
      </Button>

      {(rubricDraftCriteria.length > 0) && (
        <div className="space-y-2 mt-2 rounded-md border border-border p-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-medium text-muted-foreground">Question Rubric (Editable Draft)</h3>
            <span className="text-[10px] px-2 py-0.5 rounded border border-border bg-secondary/40">
              {rubricDraftStatus}
            </span>
          </div>

          {rubricDraftCriteria.map((c, i) => (
            <div key={i} className="space-y-1 rounded border border-border p-2">
              <input
                value={c.name}
                onChange={e => updateDraftCriterion(i, { name: e.target.value })}
                className="w-full rounded border border-input bg-background px-2 py-1 text-[11px]"
                placeholder="Criterion title"
              />
              <Textarea
                value={c.description}
                onChange={e => updateDraftCriterion(i, { description: e.target.value })}
                className="min-h-[42px] text-[11px] resize-none"
              />
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="number"
                  value={c.max_marks}
                  min={1}
                  onChange={e => updateDraftCriterion(i, { max_marks: Math.max(1, Number(e.target.value || 1)) })}
                  className="rounded border border-input bg-background px-2 py-1 text-[11px]"
                />
                <input
                  value={c.keywords_expected.join(', ')}
                  onChange={e => updateDraftCriterion(i, {
                    keywords_expected: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                  })}
                  className="col-span-2 rounded border border-input bg-background px-2 py-1 text-[11px]"
                  placeholder="keywords expected (comma separated)"
                />
              </div>
              <Textarea
                value={c.partial_credit_rules.join('\n')}
                onChange={e => updateDraftCriterion(i, {
                  partial_credit_rules: e.target.value.split('\n').map(s => s.trim()).filter(Boolean),
                })}
                className="min-h-[38px] text-[11px] resize-none"
                placeholder="Partial credit rules (one per line)"
              />
            </div>
          ))}

          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={!questionEntityId || isApprovingRubric}
            onClick={handleApproveRubric}
            className="w-full"
          >
            {isApprovingRubric ? 'Approving...' : 'Approve Rubric'}
          </Button>
        </div>
      )}
    </div>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium text-muted-foreground">
        {label}{optional && <span className="text-muted-foreground/50 ml-1">(optional)</span>}
      </label>
      {children}
    </div>
  );
}
