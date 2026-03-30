import { useState } from 'react';
import { EvaluationResult } from '@/types/exam';
import { AlertTriangle, Edit3, GitBranch } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  result: EvaluationResult | null;
  routingInfo: string | null;
  onOverride: (criterionId: string, newScore: number) => void;
  onOverrideComplete: (criterionName: string, original: number, overridden: number) => void;
}

export function EvaluationResults({ result, routingInfo, onOverride, onOverrideComplete }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');

  const save = (criterionId: string, criterionName: string, maxMarks: number, originalScore: number) => {
    const val = parseFloat(editVal);
    if (!isNaN(val) && val >= 0 && val <= maxMarks) {
      onOverride(criterionId, val);
      onOverrideComplete(criterionName, originalScore, val);
    }
    setEditing(null);
  };

  // Show routing banner even before results
  if (!result && !routingInfo) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground/40">
        <p className="text-xs">Results appear after evaluation completes.</p>
      </div>
    );
  }

  // Unsupported type
  if (routingInfo && routingInfo.includes('Planned for future version') && !result) {
    return (
      <div className="flex flex-col gap-4 h-full">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Evaluation Result</h2>
        <RoutingBanner text={routingInfo} />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center p-6 rounded-lg border border-border/40 bg-muted/10">
            <p className="text-lg font-display text-muted-foreground/60">⏳</p>
            <p className="text-sm text-muted-foreground mt-2">This answer type is planned for a future version.</p>
            <p className="text-xs text-muted-foreground/50 mt-1">Currently supported: Short Answer, Descriptive, Coding</p>
          </div>
        </div>
      </div>
    );
  }

  if (!result) return null;

  const pct = (result.totalScore / result.totalMaxScore) * 100;
  const scoreColor = pct >= 80 ? 'text-success' : pct >= 50 ? 'text-warning' : 'text-destructive';
  const barColor = pct >= 80 ? 'bg-success' : pct >= 50 ? 'bg-warning' : 'bg-destructive';

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Evaluation Result</h2>
        {result.needsReview && (
          <Badge variant="outline" className="border-warning text-warning text-[10px]">
            <AlertTriangle className="w-3 h-3 mr-1" /> Needs Review
          </Badge>
        )}
      </div>

      {/* Routing banner */}
      {routingInfo && <RoutingBanner text={routingInfo} />}

      {/* Score summary */}
      <div className="flex items-end gap-3 p-3 rounded-lg bg-muted/20 border border-border/40">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Total Score</div>
          <div className="flex items-baseline gap-1">
            <span className={`text-3xl font-display font-bold ${scoreColor}`}>{result.totalScore}</span>
            <span className="text-muted-foreground text-sm">/ {result.totalMaxScore}</span>
          </div>
          <div className="mt-1.5 h-1.5 w-28 bg-muted rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="ml-auto text-right">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</div>
          <div className="text-xl font-mono font-bold text-foreground">{(result.confidenceScore * 100).toFixed(0)}%</div>
        </div>
      </div>

      {/* Criteria */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground">Criterion Breakdown</h3>
        {result.criterionScores.map(cs => {
          const display = cs.overridden ? cs.overriddenScore! : cs.score;
          const isEditing = editing === cs.criterionId;
          return (
            <div key={cs.criterionId} className="p-2.5 rounded-md bg-muted/15 border border-border/30">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-foreground">{cs.criterionName}</span>
                <div className="flex items-center gap-2">
                  {cs.overridden && <span className="text-[10px] text-primary font-mono">overridden</span>}
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <Input type="number" value={editVal} onChange={e => setEditVal(e.target.value)}
                        className="w-14 h-6 text-xs bg-background" min={0} max={cs.maxMarks} />
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-success"
                        onClick={() => save(cs.criterionId, cs.criterionName, cs.maxMarks, cs.score)}>✓</Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-mono font-semibold text-foreground">{display}/{cs.maxMarks}</span>
                      <button onClick={() => { setEditing(cs.criterionId); setEditVal(String(display)); }}
                        className="text-muted-foreground hover:text-primary">
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{cs.reasoning}</p>
            </div>
          );
        })}
      </div>

      {/* Feedback */}
      <div>
        <h3 className="text-xs font-medium text-muted-foreground mb-1.5">Student Feedback</h3>
        <div className="p-2.5 rounded-md bg-muted/10 border border-border/30 text-xs text-foreground/80 leading-relaxed whitespace-pre-line">
          {result.feedback}
        </div>
      </div>
    </div>
  );
}

function RoutingBanner({ text }: { text: string }) {
  const isUnsupported = text.includes('Planned');
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-md border text-xs font-mono ${
      isUnsupported
        ? 'bg-warning/5 border-warning/30 text-warning'
        : 'bg-accent/5 border-accent/30 text-accent'
    }`}>
      <GitBranch className="w-3.5 h-3.5 shrink-0" />
      <span>{text}</span>
    </div>
  );
}
