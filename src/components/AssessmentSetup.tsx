import { useState } from 'react';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { demoQuestion, demoAnswer, demoCourseContext } from '@/data/demo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sparkles } from 'lucide-react';

interface Props {
  onEvaluate: (question: ExamQuestion, answer: StudentAnswer) => void;
  isRunning: boolean;
}

export function AssessmentSetup({ onEvaluate, isRunning }: Props) {
  const [questionText, setQuestionText] = useState(demoQuestion.text);
  const [rubricText, setRubricText] = useState(
    demoQuestion.rubric.map(r => `${r.name} (${r.maxMarks} marks): ${r.description}`).join('\n')
  );
  const [courseContext, setCourseContext] = useState(demoCourseContext);
  const [studentAnswer, setStudentAnswer] = useState(demoAnswer.text);
  const [studentName, setStudentName] = useState(demoAnswer.studentName);

  const handleRun = () => {
    onEvaluate(demoQuestion, { ...demoAnswer, text: studentAnswer, studentName });
  };

  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Assessment Setup</h2>
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-primary hover:text-primary"
          onClick={() => {
            setQuestionText(demoQuestion.text);
            setRubricText(demoQuestion.rubric.map(r => `${r.name} (${r.maxMarks} marks): ${r.description}`).join('\n'));
            setCourseContext(demoCourseContext);
            setStudentAnswer(demoAnswer.text);
            setStudentName(demoAnswer.studentName);
          }}
        >
          Load Demo
        </Button>
      </div>

      <Field label="Exam Question">
        <Textarea value={questionText} onChange={e => setQuestionText(e.target.value)}
          className="min-h-[70px] bg-muted/30 border-border/50 text-sm resize-none" />
      </Field>

      <Field label="Marking Rubric">
        <Textarea value={rubricText} onChange={e => setRubricText(e.target.value)}
          className="min-h-[80px] bg-muted/30 border-border/50 text-xs font-mono resize-none" />
      </Field>

      <Field label="Course Context" optional>
        <Textarea value={courseContext} onChange={e => setCourseContext(e.target.value)}
          className="min-h-[50px] bg-muted/30 border-border/50 text-sm resize-none" placeholder="Paste syllabus or notes..." />
      </Field>

      <Field label="Student Name">
        <input
          value={studentName}
          onChange={e => setStudentName(e.target.value)}
          className="w-full rounded-md border border-border/50 bg-muted/30 px-3 py-2 text-sm text-foreground outline-none focus:ring-1 focus:ring-ring"
        />
      </Field>

      <Field label="Student Answer">
        <Textarea value={studentAnswer} onChange={e => setStudentAnswer(e.target.value)}
          className="min-h-[120px] bg-muted/30 border-border/50 text-sm resize-none" />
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
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">
        {label} {optional && <span className="text-muted-foreground/50">(optional)</span>}
      </label>
      {children}
    </div>
  );
}
