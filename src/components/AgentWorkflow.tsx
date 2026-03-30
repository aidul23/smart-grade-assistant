import { AgentStep } from '@/types/exam';
import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, Circle } from 'lucide-react';

interface Props {
  steps: AgentStep[];
}

export function AgentWorkflow({ steps }: Props) {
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
        {/* Vertical line */}
        <div className="absolute left-[9px] top-1 bottom-1 w-px bg-border/60" />

        {steps.map((step, i) => {
          const isRunning = step.status === 'running';
          const isDone = step.status === 'complete';

          return (
            <motion.div
              key={step.id}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="relative flex items-start gap-3 pb-4 last:pb-0"
            >
              {/* Dot */}
              <div className="absolute -left-6 top-0.5 z-10">
                {isDone ? (
                  <CheckCircle2 className="w-[18px] h-[18px] text-success" />
                ) : isRunning ? (
                  <Loader2 className="w-[18px] h-[18px] text-primary animate-spin" />
                ) : (
                  <Circle className="w-[18px] h-[18px] text-muted-foreground/30" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className={`text-sm font-medium leading-tight ${isDone ? 'text-foreground' : isRunning ? 'text-primary' : 'text-muted-foreground/50'}`}>
                  {step.agentName}
                </p>
                <p className={`text-xs mt-0.5 ${isRunning ? 'text-muted-foreground agent-pulse' : 'text-muted-foreground/60'}`}>
                  {step.message}
                </p>
                {isDone && step.detail && (
                  <p className="text-[10px] font-mono text-muted-foreground/50 mt-0.5">→ {step.detail}</p>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
