import { AgentStep, AgentLayer } from '@/types/exam';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, GitBranch, Target, Shield, FileOutput, CheckCircle2, Loader2, Clock } from 'lucide-react';

const layerConfig: Record<AgentLayer, { label: string; icon: typeof Brain; colorClass: string }> = {
  understanding: { label: 'Understanding', icon: Brain, colorClass: 'text-agent-understanding' },
  routing: { label: 'Routing', icon: GitBranch, colorClass: 'text-agent-routing' },
  evaluation: { label: 'Evaluation', icon: Target, colorClass: 'text-agent-evaluation' },
  quality: { label: 'Quality Assurance', icon: Shield, colorClass: 'text-agent-quality' },
  output: { label: 'Output', icon: FileOutput, colorClass: 'text-agent-output' },
};

const statusIcon = (status: AgentStep['status']) => {
  switch (status) {
    case 'running': return <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />;
    case 'complete': return <CheckCircle2 className="w-3.5 h-3.5 text-success" />;
    default: return <Clock className="w-3.5 h-3.5 text-muted-foreground/40" />;
  }
};

interface AgentActivityFeedProps {
  steps: AgentStep[];
}

export function AgentActivityFeed({ steps }: AgentActivityFeedProps) {
  // Group by layer
  const layers = (['understanding', 'routing', 'evaluation', 'quality', 'output'] as AgentLayer[]);
  const grouped = layers.map(layer => ({
    layer,
    config: layerConfig[layer],
    steps: steps.filter(s => s.layer === layer),
  })).filter(g => g.steps.length > 0);

  if (steps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground/50 gap-3">
        <Brain className="w-12 h-12" />
        <p className="text-sm text-center">Agent activity will appear here<br />once evaluation begins.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto pr-2">
      <h2 className="text-lg font-display font-bold text-foreground">Agent Activity</h2>
      <AnimatePresence>
        {grouped.map(({ layer, config, steps: layerSteps }) => {
          const Icon = config.icon;
          return (
            <motion.div
              key={layer}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-lg border border-border/50 bg-secondary/20 overflow-hidden"
            >
              <div className="flex items-center gap-2 px-3 py-2 border-b border-border/30">
                <Icon className={`w-4 h-4 ${config.colorClass}`} />
                <span className={`text-xs font-semibold uppercase tracking-wider ${config.colorClass}`}>
                  {config.label} Layer
                </span>
              </div>
              <div className="p-2 space-y-1">
                {layerSteps.map(step => (
                  <motion.div
                    key={step.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`flex items-start gap-2 px-2 py-1.5 rounded-md text-xs transition-colors ${
                      step.status === 'running' ? 'bg-primary/5' : ''
                    }`}
                  >
                    {statusIcon(step.status)}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-foreground">{step.agentName}</span>
                      </div>
                      <p className={`text-muted-foreground ${step.status === 'running' ? 'agent-pulse' : ''}`}>
                        {step.message}
                      </p>
                      {step.detail && step.status === 'complete' && (
                        <p className="text-muted-foreground/60 mt-0.5 font-mono text-[10px]">
                          → {step.detail}
                        </p>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
