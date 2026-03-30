import { useState } from 'react';
import { EvaluationResult } from '@/types/exam';
import { AlertTriangle, Edit3, GitBranch, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  result: EvaluationResult | null;
  routingInfo: string | null;
  onOverrideCriterion: (criterionId: string, newScore: number) => void;
  onOverrideTotal: (newTotal: number) => void;
  onSaveNote: (criterion: string, original: number, overridden: number, reason: string) => void;
}

export function EvaluationResults({ result, routingInfo, onOverrideCriterion, onOverrideTotal, onSaveNote }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [reason, setReason] = useState('');

  const saveCriterion = (criterionId: string, criterionName: string, maxMarks: number, originalScore: number) => {
    const val = parseFloat(editVal);
    if (!isNaN(val) && val >= 0 && val <= maxMarks) {
      onOverrideCriterion(criterionId, val);
      if (reason.trim()) onSaveNote(criterionName, originalScore, val, reason.trim());
    }
    cancelEdit();
  };

  const saveTotal = (maxTotal: number, originalTotal: number) => {
    const val = parseFloat(editVal);
    if (!isNaN(val) && val >= 0 && val <= maxTotal) {
      onOverrideTotal(val);
      if (reason.trim()) onSaveNote('Total Score', originalTotal, val, reason.trim());
    }
    cancelEdit();
  };

  const cancelEdit = () => { setEditing(null); setEditVal(''); setReason(''); };

  if (!result && !routingInfo) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground/40">
        <p className="text-xs">Results appear after evaluation completes.</p>
      </div>
    );
  }

  if (routingInfo?.includes('Planned for future version') && !result) {
    return (
      <div className="flex flex-col gap-4 h-full">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Evaluation Result</h2>
        <RoutingBanner text={routingInfo} />
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center p-6 rounded-lg border border-border bg-secondary/30">
            <p className="text-2xl mb-2">⏳</p>
            <p className="text-sm text-muted-foreground">Planned for a future version.</p>
            <p className="text-[11px] text-muted-foreground/60 mt-1">Supported: Short Answer · Descriptive · Coding</p>
          </div>
        </div>
      </div>
    );
  }

  if (!result) return null;

  const computedTotal = result.criterionScores.reduce((s, cs) => s + (cs.overridden ? cs.overriddenScore! : cs.score), 0);
  const displayTotal = result.totalScore;
  const totalWasOverridden = displayTotal !== computedTotal;
  const pct = (displayTotal / result.totalMaxScore) * 100;
  const scoreColor = pct >= 80 ? 'text-success' : pct >= 50 ? 'text-warning' : 'text-destructive';
  const barColor = pct >= 80 ? 'bg-success' : pct >= 50 ? 'bg-warning' : 'bg-destructive';

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Evaluation Result</h2>

      {routingInfo && <RoutingBanner text={routingInfo} />}

      {result.needsReview && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-warning/10 border border-warning/20 text-[12px] text-warning font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Flagged for instructor review
        </div>
      )}

      {/* Score card */}
      <div className="p-3 rounded-lg border border-border bg-card">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Total Score</div>
            {editing === '__total__' ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Input type="number" value={editVal} onChange={e => setEditVal(e.target.value)}
                    className="w-16 h-7 text-sm font-mono" min={0} max={result.totalMaxScore} autoFocus />
                  <span className="text-muted-foreground text-sm">/ {result.totalMaxScore}</span>
                  <Button size="icon" variant="ghost" className="h-6 w-6 text-success" onClick={() => saveTotal(result.totalMaxScore, computedTotal)}><Check className="w-3 h-3" /></Button>
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={cancelEdit}><X className="w-3 h-3" /></Button>
                </div>
                <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (optional)"
                  className="w-full rounded border border-input bg-background px-2 py-1 text-[11px] outline-none focus:ring-1 focus:ring-ring/30" />
              </div>
            ) : (
              <div className="flex items-baseline gap-1.5">
                <span className={`text-2xl font-bold tabular-nums ${scoreColor}`}>{displayTotal}</span>
                <span className="text-muted-foreground text-sm">/ {result.totalMaxScore}</span>
                <button onClick={() => { setEditing('__total__'); setEditVal(String(displayTotal)); }} className="ml-1 text-muted-foreground/40 hover:text-primary">
                  <Edit3 className="w-3 h-3" />
                </button>
                {totalWasOverridden && <span className="text-[10px] text-primary font-medium ml-1">overridden</span>}
              </div>
            )}
            {editing !== '__total__' && (
              <div className="mt-1.5 h-1 w-24 bg-secondary rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            )}
          </div>
          {editing !== '__total__' && (
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</div>
              <div className="text-lg font-mono font-semibold tabular-nums text-foreground">{(result.confidenceScore * 100).toFixed(0)}%</div>
            </div>
          )}
        </div>
      </div>

      {/* Criteria */}
      <div className="space-y-1.5">
        <h3 className="text-[11px] font-medium text-muted-foreground">Criterion Breakdown</h3>
        {result.criterionScores.map(cs => {
          const display = cs.overridden ? cs.overriddenScore! : cs.score;
          const isEditing = editing === cs.criterionId;
          return (
            <div key={cs.criterionId} className={`p-2.5 rounded-md border ${isEditing ? 'border-primary/30 bg-primary/5' : 'border-border bg-card'}`}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-medium text-foreground">{cs.criterionName}</span>
                <div className="flex items-center gap-1.5">
                  {cs.overridden && !isEditing && <span className="text-[10px] text-primary font-medium">overridden</span>}
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <Input type="number" value={editVal} onChange={e => setEditVal(e.target.value)}
                        className="w-12 h-5 text-[11px] font-mono" min={0} max={cs.maxMarks} autoFocus />
                      <span className="text-[11px] text-muted-foreground">/{cs.maxMarks}</span>
                      <Button size="icon" variant="ghost" className="h-5 w-5 text-success"
                        onClick={() => saveCriterion(cs.criterionId, cs.criterionName, cs.maxMarks, cs.score)}><Check className="w-2.5 h-2.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-5 w-5" onClick={cancelEdit}><X className="w-2.5 h-2.5" /></Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="text-[13px] font-mono font-semibold tabular-nums text-foreground">{display}/{cs.maxMarks}</span>
                      <button onClick={() => { setEditing(cs.criterionId); setEditVal(String(display)); setReason(''); }}
                        className="text-muted-foreground/40 hover:text-primary"><Edit3 className="w-3 h-3" /></button>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">{cs.reasoning}</p>
              {isEditing && (
                <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason for override (optional)"
                  className="mt-1.5 w-full rounded border border-input bg-background px-2 py-1 text-[11px] outline-none focus:ring-1 focus:ring-ring/30" />
              )}
            </div>
          );
        })}
      </div>

      {/* Feedback */}
      <div>
        <h3 className="text-[11px] font-medium text-muted-foreground mb-1">Student Feedback</h3>
        <div className="p-2.5 rounded-md border border-border bg-card text-[12px] text-foreground/80 leading-relaxed whitespace-pre-line">
          {result.feedback}
        </div>
      </div>
    </div>
  );
}

function RoutingBanner({ text }: { text: string }) {
  const isUnsupported = text.includes('Planned');
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-[11px] font-mono ${
      isUnsupported ? 'bg-warning/5 border-warning/20 text-warning' : 'bg-primary/5 border-primary/20 text-primary'
    }`}>
      <GitBranch className="w-3 h-3 shrink-0" />
      <span>{text}</span>
    </div>
  );
}
