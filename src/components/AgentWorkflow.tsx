import { useState } from 'react';
import { AgentStep } from '@/types/exam';
import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, Circle, ChevronRight, ChevronDown } from 'lucide-react';

interface Props {
  steps: AgentStep[];
}

function JsonValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground/50">null</span>;

  if (typeof value === 'string') return <span className="text-success">"{value}"</span>;
  if (typeof value === 'number') return <span className="text-accent">{value}</span>;
  if (typeof value === 'boolean') return <span className="text-primary">{value ? 'true' : 'false'}</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground/60">[]</span>;
    // Simple string arrays render inline
    if (value.every(v => typeof v === 'string') && value.length <= 4) {
      return (
        <span>
          [
          {value.map((v, i) => (
            <span key={i}>
              <span className="text-success">"{v as string}"</span>
              {i < value.length - 1 && <span className="text-muted-foreground">, </span>}
            </span>
          ))}
          ]
        </span>
      );
    }
    return (
      <div className="ml-3">
        {value.map((item, i) => (
          <div key={i} className="flex items-start gap-1">
            <span className="text-muted-foreground/40 select-none">-</span>
            <JsonValue value={item} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return (
      <div className={depth > 0 ? 'ml-3' : ''}>
        {entries.map(([k, v]) => (
          <div key={k} className="flex items-start gap-1.5 py-px">
            <span className="text-primary/80 shrink-0">{k}:</span>
            <JsonValue value={v} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }

  return <span>{String(value)}</span>;
}

export function AgentWorkflow({ steps }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  if (steps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground/40 gap-2">
        <Circle className="w-8 h-8" />
        <p className="text-xs text-center">Agent workflow will appear here.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-0 h-full overflow-y-auto">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Agent Workflow</h2>
      <div className="relative pl-6">
        <div className="absolute left-[9px] top-1 bottom-1 w-px bg-border/60" />

        {steps.map((step, i) => {
          const isRunning = step.status === 'running';
          const isDone = step.status === 'complete';
          const isOpen = expanded.has(step.id);
          const hasOutput = isDone && step.output;

          return (
            <motion.div
              key={step.id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="relative pb-3 last:pb-0"
            >
              {/* Timeline dot */}
              <div className="absolute -left-6 top-0.5 z-10">
                {isDone ? (
                  <CheckCircle2 className="w-[18px] h-[18px] text-success" />
                ) : isRunning ? (
                  <Loader2 className="w-[18px] h-[18px] text-primary animate-spin" />
                ) : (
                  <Circle className="w-[18px] h-[18px] text-muted-foreground/30" />
                )}
              </div>

              {/* Agent header */}
              <button
                onClick={() => hasOutput && toggle(step.id)}
                className={`flex items-start gap-1.5 w-full text-left ${hasOutput ? 'cursor-pointer' : 'cursor-default'}`}
                disabled={!hasOutput}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1">
                    <p className={`text-sm font-medium leading-tight ${isDone ? 'text-foreground' : isRunning ? 'text-primary' : 'text-muted-foreground/50'}`}>
                      {step.agentName}
                    </p>
                    {hasOutput && (
                      isOpen
                        ? <ChevronDown className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                        : <ChevronRight className="w-3 h-3 text-muted-foreground/60 shrink-0" />
                    )}
                  </div>
                  <p className={`text-xs mt-0.5 ${isRunning ? 'text-muted-foreground agent-pulse' : 'text-muted-foreground/60'}`}>
                    {step.message}
                  </p>
                </div>
              </button>

              {/* Expandable output card */}
              {hasOutput && isOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-1.5 ml-0 rounded-md border border-border/40 bg-muted/15 p-2.5 overflow-x-auto"
                >
                  <div className="font-mono text-[11px] leading-relaxed text-foreground/80">
                    <JsonValue value={step.output} />
                  </div>
                </motion.div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
