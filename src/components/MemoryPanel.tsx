import { CalibrationNote } from '@/types/exam';
import { Bookmark, Clock, Trash2, Lightbulb } from 'lucide-react';

const exampleNotes = [
  "Give partial credit for partially correct definitions",
  "Be lenient when concept is correct but wording is weak",
  "Require at least two valid examples for full marks",
];

interface Props {
  notes: CalibrationNote[];
  onRemove: (id: string) => void;
}

export function MemoryPanel({ notes, onRemove }: Props) {
  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Memory / Calibration</h2>

      {notes.length === 0 && (
        <div className="text-center py-4 text-muted-foreground/40">
          <Bookmark className="w-5 h-5 mx-auto mb-2" />
          <p className="text-[11px]">Override a score to create<br />calibration memory.</p>
        </div>
      )}

      {/* Saved notes */}
      {notes.map(n => (
        <div key={n.id} className="p-2.5 rounded-md bg-muted/15 border border-border/30 group">
          <div className="flex items-start justify-between mb-1">
            <span className="text-[11px] font-medium text-foreground">{n.criterion}</span>
            <button onClick={() => onRemove(n.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground/50 hover:text-destructive transition-opacity">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
          <div className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" />
            {n.studentName} · {n.originalScore} → {n.overriddenScore}
          </div>
          <p className="text-[11px] text-foreground/70 italic leading-relaxed">"{n.note}"</p>
        </div>
      ))}

      {/* Example guidelines */}
      <div className="mt-auto pt-2 border-t border-border/20">
        <div className="flex items-center gap-1.5 mb-2">
          <Lightbulb className="w-3 h-3 text-primary/60" />
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground/50 font-semibold">Example Guidelines</span>
        </div>
        {exampleNotes.map((note, i) => (
          <p key={i} className="text-[10px] text-muted-foreground/40 italic mb-1 pl-1 border-l-2 border-border/20">
            "{note}"
          </p>
        ))}
      </div>
    </div>
  );
}
