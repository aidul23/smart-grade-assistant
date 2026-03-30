import { CalibrationNote, EvaluationResult } from '@/types/exam';
import { Bookmark, Clock, Trash2, Lightbulb, Sparkles } from 'lucide-react';

const exampleNotes = [
  "Give partial credit for partially correct definitions",
  "Be lenient when concept is correct but wording is weak",
  "Require at least two valid examples for full marks",
];

interface Props {
  notes: CalibrationNote[];
  onRemove: (id: string) => void;
  autoInsights?: string[];
}

export function MemoryPanel({ notes, onRemove, autoInsights }: Props) {
  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Memory</h2>

      {/* Auto-generated insights */}
      {autoInsights && autoInsights.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-primary" />
            <span className="text-[10px] uppercase tracking-wider text-primary font-medium">Auto Insights</span>
          </div>
          {autoInsights.map((insight, i) => (
            <p key={i} className="text-[10px] text-foreground/70 pl-2 border-l-2 border-primary/30 leading-snug">
              {insight}
            </p>
          ))}
        </div>
      )}

      {notes.length === 0 && !autoInsights?.length && (
        <div className="text-center py-6 text-muted-foreground/40">
          <Bookmark className="w-5 h-5 mx-auto mb-2" />
          <p className="text-[11px] leading-snug">Override a score with a reason<br />to build grading memory.</p>
        </div>
      )}

      {notes.map(n => (
        <div key={n.id} className="p-2 rounded-md border border-border bg-card group">
          <div className="flex items-start justify-between gap-1">
            <span className="text-[11px] font-medium text-foreground leading-tight">{n.criterion}</span>
            <button onClick={() => onRemove(n.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground/40 hover:text-destructive transition-opacity shrink-0 mt-px">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" />
            {n.studentName} · {n.originalScore} → {n.overriddenScore}
          </div>
          <p className="text-[11px] text-foreground/60 italic mt-1 leading-snug">"{n.note}"</p>
        </div>
      ))}

      {/* Examples */}
      <div className="mt-auto pt-3 border-t border-border">
        <div className="flex items-center gap-1 mb-1.5">
          <Lightbulb className="w-3 h-3 text-muted-foreground/40" />
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/40 font-medium">Example Notes</span>
        </div>
        {exampleNotes.map((note, i) => (
          <p key={i} className="text-[10px] text-muted-foreground/35 italic mb-1 pl-2 border-l-2 border-border leading-snug">
            "{note}"
          </p>
        ))}
      </div>
    </div>
  );
}
