import { useState } from 'react';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { demoPresets } from '@/data/demo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sparkles } from 'lucide-react';

interface Props {
  onEvaluate: (question: ExamQuestion, answer: StudentAnswer) => void;
  isRunning: boolean;
}

export function AssessmentSetup({ onEvaluate, isRunning }: Props) {
  const first = demoPresets[0];
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [questionText, setQuestionText] = useState(first.question.text);
  const [rubricText, setRubricText] = useState(
    first.question.rubric.map(r => `${r.name} (${r.maxMarks} marks): ${r.description}`).join('\n')
  );
  const [courseContext, setCourseContext] = useState(first.courseContext);
  const [studentAnswer, setStudentAnswer] = useState(first.answer.text);
  const [studentName, setStudentName] = useState(first.answer.studentName);

  const loadPreset = (idx: number) => {
    const p = demoPresets[idx];
    setSelectedPreset(idx);
    setQuestionText(p.question.text);
    setRubricText(p.question.rubric.map(r => `${r.name} (${r.maxMarks} marks): ${r.description}`).join('\n'));
    setCourseContext(p.courseContext);
    setStudentAnswer(p.answer.text);
    setStudentName(p.answer.studentName);
  };

  const handleRun = () => {
    const preset = demoPresets[selectedPreset];
    onEvaluate(preset.question, { ...preset.answer, text: studentAnswer, studentName });
  };

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto pr-1">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Assessment Setup</h2>

      {/* Demo Presets */}
      <div className="space-y-1">
        <label className="text-[10px] font-medium text-muted-foreground/70 uppercase tracking-wider">Demo Presets</label>
        <div className="flex flex-wrap gap-1.5">
          {demoPresets.map((p, i) => (
            <button
              key={i}
              onClick={() => loadPreset(i)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors border ${
                selectedPreset === i
                  ? 'bg-primary/15 border-primary/40 text-primary'
                  : 'bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <Field label="Exam Question">
        <Textarea value={questionText} onChange={e => setQuestionText(e.target.value)}
          className="min-h-[60px] bg-muted/30 border-border/50 text-sm resize-none" />
      </Field>

      <Field label="Marking Rubric">
        <Textarea value={rubricText} onChange={e => setRubricText(e.target.value)}
          className="min-h-[70px] bg-muted/30 border-border/50 text-[11px] font-mono resize-none" />
      </Field>

      <Field label="Course Context" optional>
        <Textarea value={courseContext} onChange={e => setCourseContext(e.target.value)}
          className="min-h-[40px] bg-muted/30 border-border/50 text-sm resize-none" />
      </Field>

      <Field label="Student Name">
        <input
          value={studentName}
          onChange={e => setStudentName(e.target.value)}
          className="w-full rounded-md border border-border/50 bg-muted/30 px-3 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
        />
      </Field>

      <Field label="Student Answer">
        <Textarea value={studentAnswer} onChange={e => setStudentAnswer(e.target.value)}
          className="min-h-[100px] bg-muted/30 border-border/50 text-sm resize-none" />
      </Field>

      <Button onClick={handleRun} disabled={isRunning} className="w-full bg-primary text-primary-foreground font-medium shadow-gold" size="lg">
        {isRunning ? (
          <span className="flex items-center gap-2">
            <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
            Running Agents...
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Evaluate
          </span>
        )}
      </Button>
    </div>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-muted-foreground">
        {label} {optional && <span className="text-muted-foreground/50">(optional)</span>}
      </label>
      {children}
    </div>
  );
}
