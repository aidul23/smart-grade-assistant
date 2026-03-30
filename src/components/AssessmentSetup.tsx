import { useState } from 'react';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { demoPresets } from '@/data/demo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Play } from 'lucide-react';

interface Props {
  onEvaluate: (question: ExamQuestion, answer: StudentAnswer) => void;
  isRunning: boolean;
}

export function AssessmentSetup({ onEvaluate, isRunning }: Props) {
  const first = demoPresets[0];
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [questionText, setQuestionText] = useState(first.question.text);
  const [rubricText, setRubricText] = useState(
    first.question.rubric.map(r => `${r.name} (${r.maxMarks}m): ${r.description}`).join('\n')
  );
  const [courseContext, setCourseContext] = useState(first.courseContext);
  const [studentAnswer, setStudentAnswer] = useState(first.answer.text);
  const [studentName, setStudentName] = useState(first.answer.studentName);

  const loadPreset = (idx: number) => {
    const p = demoPresets[idx];
    setSelectedPreset(idx);
    setQuestionText(p.question.text);
    setRubricText(p.question.rubric.map(r => `${r.name} (${r.maxMarks}m): ${r.description}`).join('\n'));
    setCourseContext(p.courseContext);
    setStudentAnswer(p.answer.text);
    setStudentName(p.answer.studentName);
  };

  const handleRun = () => {
    const preset = demoPresets[selectedPreset];
    onEvaluate(preset.question, { ...preset.answer, text: studentAnswer, studentName });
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
        <Textarea value={questionText} onChange={e => setQuestionText(e.target.value)}
          className="min-h-[56px] text-sm resize-none" />
      </Field>

      <Field label="Rubric">
        <Textarea value={rubricText} onChange={e => setRubricText(e.target.value)}
          className="min-h-[64px] text-[11px] font-mono resize-none" />
      </Field>

      <Field label="Course Context" optional>
        <Textarea value={courseContext} onChange={e => setCourseContext(e.target.value)}
          className="min-h-[36px] text-sm resize-none" />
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
