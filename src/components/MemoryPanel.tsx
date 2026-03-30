import { useState } from 'react';
import { CalibrationNote } from '@/types/exam';
import { Bookmark, Clock } from 'lucide-react';

interface Props {
  notes: CalibrationNote[];
}

export function MemoryPanel({ notes }: Props) {
  if (notes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground/40 gap-2">
        <Bookmark className="w-6 h-6" />
        <p className="text-xs text-center">Override a score and add a calibration note<br />to build grading memory.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Memory / Calibration</h2>
      <div className="space-y-2">
        {notes.map(n => (
          <div key={n.id} className="p-3 rounded-md bg-muted/15 border border-border/30">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-foreground">{n.criterion}</span>
              <span className="text-[10px] font-mono text-muted-foreground/60 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {new Date(n.timestamp).toLocaleTimeString()}
              </span>
            </div>
            <div className="text-[10px] text-muted-foreground mb-1">
              {n.studentName} — Score changed: {n.originalScore} → {n.overriddenScore}
            </div>
            <p className="text-xs text-foreground/70 italic">"{n.note}"</p>
          </div>
        ))}
      </div>
    </div>
  );
}
