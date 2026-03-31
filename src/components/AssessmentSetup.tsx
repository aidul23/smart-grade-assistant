import { useState } from 'react';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { demoPresets } from '@/data/demo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Play, Wand2, Upload } from 'lucide-react';
import {
  approveQuestionRubric,
  createQuestionAndGenerateRubric,
  GeneratedRubricCriterion,
  parseQuestionDocument,
  type ParsedQuestionItem,
} from '@/lib/api';

interface Props {
  onEvaluate: (question: ExamQuestion, answer: StudentAnswer, knowledgeFiles: File[]) => void;
  onBulkEvaluate?: (question: ExamQuestion, knowledgeFiles: File[], bulkFiles: File[]) => void;
  isRunning: boolean;
}

interface ManualQuestionItem {
  id: string;
  index: number;
  text: string;
  marks: number;
}

export function AssessmentSetup({ onEvaluate, onBulkEvaluate, isRunning }: Props) {
  const first = demoPresets[0];
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [questionText, setQuestionText] = useState('');
  const [rubricText, setRubricText] = useState('');
  const [courseContext, setCourseContext] = useState(first.courseContext);
  const [studentAnswer, setStudentAnswer] = useState(first.answer.text);
  const [studentName, setStudentName] = useState(first.answer.studentName);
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
  const [questionExtractPreview, setQuestionExtractPreview] = useState<string>('');
  const [manualQuestionMarks, setManualQuestionMarks] = useState<number>(1);
  const [manualQuestions, setManualQuestions] = useState<ManualQuestionItem[]>([]);

  const loadPreset = (idx: number) => {
    const p = demoPresets[idx];
    setSelectedPreset(idx);
    setQuestionText('');
    setRubricText('');
    setCourseContext(p.courseContext);
    setStudentAnswer(p.answer.text);
    setStudentName(p.answer.studentName);
    setManualQuestions([]);
    setManualQuestionMarks(1);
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

  const handleRun = () => {
    const preset = demoPresets[selectedPreset];
    const rubric = parseRubricText(rubricText);
    const manualQuestionText = manualQuestions.map((q) => `Q${q.index}: ${q.text}`).join('\n\n');
    const parsedQuestionText = parsedQuestions.map((q) => q.text).join('\n\n');
    const effectiveQuestionText = manualQuestionText || parsedQuestionText || questionText;
    const totalFromManual = manualQuestions.reduce((sum, q) => sum + q.marks, 0);
    const effectiveTotalMarks = totalFromManual > 0 ? totalFromManual : preset.question.totalMarks;
    const question = {
      ...preset.question,
      text: effectiveQuestionText,
      rubric,
      type: preset.type,
      courseContext,
      totalMarks: effectiveTotalMarks,
    };

    onEvaluate(question, { ...preset.answer, questionId: question.id, text: studentAnswer, studentName }, knowledgeFiles);
  };

  const handleBulkEvaluate = () => {
    if (!onBulkEvaluate || bulkFiles.length === 0) return;
    const preset = demoPresets[selectedPreset];
    const rubric = parseRubricText(rubricText);
    const manualQuestionText = manualQuestions.map((q) => `Q${q.index}: ${q.text}`).join('\n\n');
    const parsedQuestionText = parsedQuestions.map((q) => q.text).join('\n\n');
    const effectiveQuestionText = manualQuestionText || parsedQuestionText || questionText;
    const totalFromManual = manualQuestions.reduce((sum, q) => sum + q.marks, 0);
    const effectiveTotalMarks = totalFromManual > 0 ? totalFromManual : preset.question.totalMarks;
    const question: ExamQuestion = {
      ...preset.question,
      text: effectiveQuestionText,
      rubric,
      type: 'descriptive',
      courseContext,
      totalMarks: effectiveTotalMarks,
    };
    onBulkEvaluate(question, knowledgeFiles, bulkFiles);
  };

  const handleGenerateRubric = async () => {
    setIsGeneratingRubric(true);
    try {
      const parsedQuestionTexts = parsedQuestions.map((q) => q.text).filter(Boolean);
      const manualQuestionTexts = manualQuestions.map((q) => `Q${q.index}: ${q.text}`);
      const effectiveQuestionText = manualQuestionTexts.join('\n\n') || parsedQuestionTexts.join('\n\n') || questionText;
      const totalFromManual = manualQuestions.reduce((sum, q) => sum + q.marks, 0);
      const generated = await createQuestionAndGenerateRubric({
        questionText: effectiveQuestionText,
        parsedQuestions: manualQuestionTexts.length > 0 ? manualQuestionTexts : parsedQuestionTexts,
        teacherInstruction,
        courseContext,
        modelAnswer,
        totalMarks: totalFromManual > 0 ? totalFromManual : demoPresets[selectedPreset].question.totalMarks,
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
    setQuestionExtractPreview('');
    try {
      const parsed = await parseQuestionDocument(file);
      setQuestionParseStatus(`Parsed ${parsed.parsed_questions.length} question(s) from ${parsed.source_name}.`);
      setParsedQuestions(parsed.parsed_questions);
      setQuestionExtractPreview(parsed.extracted_preview);
    } catch (err) {
      setQuestionParseStatus(err instanceof Error ? err.message : 'Failed to parse document.');
    } finally {
      setIsParsingQuestionDoc(false);
    }
  };

  const handleSaveManualQuestion = () => {
    const text = questionText.trim();
    if (!text) return;
    const marks = Math.max(1, Number(manualQuestionMarks || 1));
    setManualQuestions((prev) => [
      ...prev,
      {
        id: `mq-${Date.now()}-${prev.length + 1}`,
        index: prev.length + 1,
        text,
        marks,
      },
    ]);
    setQuestionText('');
    setManualQuestionMarks(1);
  };

  const hasQuestionInput =
    manualQuestions.length > 0 ||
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

      {/* Presets */}
      <div className="flex flex-wrap gap-1.5">
        {demoPresets.map((p, i) => (
          <button
            key={i}
            onClick={() => loadPreset(i)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              selectedPreset === i
                ? 'bg-primary/10 border-primary/30 text-primary'
                : 'bg-background border-border text-muted-foreground hover:border-primary/20'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <Field label="Exam Question">
        <div className="space-y-1.5">
          <p className="text-[10px] text-muted-foreground">
            For reliable parsing in this test phase, use question lines in format: <span className="font-mono">Q1: ...</span>, <span className="font-mono">Q2: ...</span>
          </p>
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
                    <summary className="cursor-pointer text-[11px]">Q{q.index}</summary>
                    <p className="text-[11px] text-foreground/80 mt-1 whitespace-pre-wrap">{q.text}</p>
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
          <div className="rounded border border-border bg-card px-2 py-2 space-y-1.5">
            <div className="grid grid-cols-4 gap-1.5 items-center">
              <input
                type="number"
                min={1}
                value={manualQuestionMarks}
                onChange={(e) => setManualQuestionMarks(Math.max(1, Number(e.target.value || 1)))}
                className="col-span-1 rounded border border-input bg-background px-2 py-1 text-[11px]"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="col-span-3"
                onClick={handleSaveManualQuestion}
                disabled={!questionText.trim()}
              >
                Save Question + Marks
              </Button>
            </div>
            {manualQuestions.length > 0 && (
              <details className="rounded border border-border px-2 py-1">
                <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground">
                  Questions ({manualQuestions.length})
                </summary>
                <div className="mt-2 space-y-1.5">
                  {manualQuestions.map((q) => (
                    <details key={q.id} className="rounded border border-border px-2 py-1">
                      <summary className="cursor-pointer text-[11px]">Q{q.index} ({q.marks}m)</summary>
                      <p className="text-[11px] text-foreground/80 mt-1 whitespace-pre-wrap">{q.text}</p>
                    </details>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
        <Textarea
          value={questionText}
          onChange={e => setQuestionText(e.target.value)}
          placeholder="Type one question at a time here, set marks, then click Save Question + Marks"
          className="min-h-[56px] text-sm resize-none"
        />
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

      <Field label="Course Context" optional>
        <Textarea value={courseContext} onChange={e => setCourseContext(e.target.value)}
          className="min-h-[36px] text-sm resize-none" />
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

      <Field label="Student Name">
        <input
          value={studentName}
          onChange={e => setStudentName(e.target.value)}
          className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring/20"
        />
      </Field>

      <Field label="Student Answer">
        <Textarea value={studentAnswer} onChange={e => setStudentAnswer(e.target.value)}
          className="min-h-[90px] text-sm resize-none" />
      </Field>

      <Button onClick={handleRun} disabled={isRunning} size="default" className="w-full mt-1">
        {isRunning ? (
          <span className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
            Running...
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Play className="w-3.5 h-3.5" /> Evaluate
          </span>
        )}
      </Button>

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
