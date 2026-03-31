import { useState } from 'react';
import { AgentStep } from '@/types/exam';
import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, Circle, ChevronRight, ChevronDown, BookOpen } from 'lucide-react';

interface Props {
  steps: AgentStep[];
}

function JsonValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">null</span>;
  if (typeof value === 'string') return <span className="text-success">"{value}"</span>;
  if (typeof value === 'number') return <span className="text-primary">{value}</span>;
  if (typeof value === 'boolean') return <span className="text-destructive">{value ? 'true' : 'false'}</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">[]</span>;
    if (value.every(v => typeof v === 'string') && value.length <= 4) {
      return (
        <span>
          [{value.map((v, i) => (
            <span key={i}>
              <span className="text-success">"{v as string}"</span>
              {i < value.length - 1 && ', '}
            </span>
          ))}]
        </span>
      );
    }
    return (
      <div className="ml-3">
        {value.map((item, i) => (
          <div key={i} className="flex items-start gap-1">
            <span className="text-muted-foreground select-none">-</span>
            <JsonValue value={item} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }

  if (typeof value === 'object') {
    return (
      <div className={depth > 0 ? 'ml-3' : ''}>
        {Object.entries(value as Record<string, unknown>).map(([k, v]) => (
          <div key={k} className="flex items-start gap-1.5 py-px">
            <span className="text-foreground/70 shrink-0">{k}:</span>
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
        <Circle className="w-6 h-6" />
        <p className="text-xs">Agent workflow will appear here.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Agent Workflow</h2>
      <div className="relative pl-6">
        <div className="absolute left-[7px] top-1 bottom-1 w-px bg-border" />

        {steps.map((step, i) => {
          const isRunning = step.status === 'running';
          const isDone = step.status === 'complete';
          const isOpen = expanded.has(step.id);
          const hasOutput = isDone && step.output;

          return (
            <motion.div
              key={step.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="relative pb-3.5 last:pb-0"
            >
              <div className="absolute -left-6 top-[3px] z-10 bg-background rounded-full">
                {isDone ? (
                  <CheckCircle2 className="w-[15px] h-[15px] text-success" />
                ) : isRunning ? (
                  <Loader2 className="w-[15px] h-[15px] text-primary animate-spin" />
                ) : (
                  <Circle className="w-[15px] h-[15px] text-border" />
                )}
              </div>

              <button
                onClick={() => hasOutput && toggle(step.id)}
                className={`w-full text-left ${hasOutput ? 'cursor-pointer group' : 'cursor-default'}`}
                disabled={!hasOutput}
              >
                <div className="flex items-center gap-1">
                  <span className={`text-[13px] font-medium ${isDone ? 'text-foreground' : isRunning ? 'text-primary' : 'text-muted-foreground/40'}`}>
                    {step.agentName}
                  </span>
                  {hasOutput && (
                    isOpen
                      ? <ChevronDown className="w-3 h-3 text-muted-foreground" />
                      : <ChevronRight className="w-3 h-3 text-muted-foreground/40 group-hover:text-muted-foreground" />
                  )}
                </div>
                <p className={`text-[11px] leading-snug mt-0.5 ${isRunning ? 'text-muted-foreground agent-pulse' : 'text-muted-foreground/60'}`}>
                  {step.message}
                </p>
              </button>

              {hasOutput && isOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="mt-1.5 rounded-md border border-border bg-secondary/50 p-2 overflow-x-auto"
                >
                  <div className="font-mono text-[10px] leading-relaxed text-foreground/80">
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
