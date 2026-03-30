import { useState } from 'react';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { demoQuestion, demoAnswers, demoCourseMaterials } from '@/data/demo';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { BookOpen, FileText, Users, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

interface ExamInputPanelProps {
  onEvaluate: (question: ExamQuestion, answers: StudentAnswer[]) => void;
  isEvaluating: boolean;
}

export function ExamInputPanel({ onEvaluate, isEvaluating }: ExamInputPanelProps) {
  const [questionText, setQuestionText] = useState(demoQuestion.text);
  const [rubricText, setRubricText] = useState(
    demoQuestion.rubric.map(r => `${r.name} (${r.maxMarks} marks): ${r.description}`).join('\n\n')
  );
  const [courseMaterials, setCourseMaterials] = useState(demoCourseMaterials);
  const [answers, setAnswers] = useState(demoAnswers.map(a => ({ name: a.studentName, text: a.text })));
  const [expandedAnswer, setExpandedAnswer] = useState<number | null>(0);

  const handleEvaluate = () => {
    onEvaluate(demoQuestion, demoAnswers);
  };

  const handleLoadDemo = () => {
    setQuestionText(demoQuestion.text);
    setRubricText(demoQuestion.rubric.map(r => `${r.name} (${r.maxMarks} marks): ${r.description}`).join('\n\n'));
    setCourseMaterials(demoCourseMaterials);
    setAnswers(demoAnswers.map(a => ({ name: a.studentName, text: a.text })));
  };

  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto pr-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-display font-bold text-foreground">Exam Input</h2>
        <Button variant="outline" size="sm" onClick={handleLoadDemo} className="text-xs border-primary/30 text-primary hover:bg-primary/10">
          <Sparkles className="w-3 h-3 mr-1" />
          Load Demo
        </Button>
      </div>

      {/* Question */}
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <FileText className="w-4 h-4 text-primary" />
          Exam Question
        </label>
        <Textarea
          value={questionText}
          onChange={e => setQuestionText(e.target.value)}
          className="min-h-[80px] bg-secondary/50 border-border/50 text-foreground resize-none text-sm"
          placeholder="Enter exam question..."
        />
      </div>

      {/* Rubric */}
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <BookOpen className="w-4 h-4 text-accent" />
          Marking Rubric
        </label>
        <Textarea
          value={rubricText}
          onChange={e => setRubricText(e.target.value)}
          className="min-h-[100px] bg-secondary/50 border-border/50 text-foreground resize-none text-sm font-mono text-xs"
          placeholder="Enter rubric or leave blank for AI-generated rubric..."
        />
      </div>

      {/* Course Materials */}
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <BookOpen className="w-4 h-4 text-agent-understanding" />
          Course Materials <span className="text-xs text-muted-foreground/60">(optional)</span>
        </label>
        <Textarea
          value={courseMaterials}
          onChange={e => setCourseMaterials(e.target.value)}
          className="min-h-[60px] bg-secondary/50 border-border/50 text-foreground resize-none text-sm"
          placeholder="Paste syllabus or course notes..."
        />
      </div>

      {/* Student Answers */}
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Users className="w-4 h-4 text-agent-evaluation" />
          Student Answers ({answers.length})
        </label>
        <div className="space-y-2">
          {answers.map((ans, i) => (
            <div key={i} className="rounded-lg border border-border/50 bg-secondary/30 overflow-hidden">
              <button
                onClick={() => setExpandedAnswer(expandedAnswer === i ? null : i)}
                className="w-full flex items-center justify-between p-3 text-sm font-medium text-foreground hover:bg-secondary/50 transition-colors"
              >
                <span>{ans.name}</span>
                {expandedAnswer === i ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {expandedAnswer === i && (
                <div className="px-3 pb-3">
                  <Textarea
                    value={ans.text}
                    onChange={e => {
                      const next = [...answers];
                      next[i] = { ...next[i], text: e.target.value };
                      setAnswers(next);
                    }}
                    className="min-h-[120px] bg-muted/30 border-border/30 text-foreground resize-none text-sm"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Evaluate Button */}
      <Button
        onClick={handleEvaluate}
        disabled={isEvaluating}
        className="w-full bg-primary text-primary-foreground font-semibold shadow-gold hover:opacity-90 transition-opacity"
        size="lg"
      >
        {isEvaluating ? (
          <span className="flex items-center gap-2">
            <span className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
            Evaluating...
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            Run Multi-Agent Evaluation
          </span>
        )}
      </Button>
    </div>
  );
}
