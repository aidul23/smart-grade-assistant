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
  const [editing, setEditing] = useState<string | null>(null); // criterionId or '__total__'
  const [editVal, setEditVal] = useState('');
  const [reason, setReason] = useState('');

  const saveCriterion = (criterionId: string, criterionName: string, maxMarks: number, originalScore: number) => {
    const val = parseFloat(editVal);
    if (!isNaN(val) && val >= 0 && val <= maxMarks) {
      onOverrideCriterion(criterionId, val);
      if (reason.trim()) {
        onSaveNote(criterionName, originalScore, val, reason.trim());
      }
    }
    setEditing(null);
    setEditVal('');
    setReason('');
  };

  const saveTotal = (maxTotal: number, originalTotal: number) => {
    const val = parseFloat(editVal);
    if (!isNaN(val) && val >= 0 && val <= maxTotal) {
      onOverrideTotal(val);
      if (reason.trim()) {
        onSaveNote('Total Score', originalTotal, val, reason.trim());
      }
    }
    setEditing(null);
    setEditVal('');
    setReason('');
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditVal('');
    setReason('');
  };

  if (!result && !routingInfo) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground/40">
        <p className="text-xs">Results appear after evaluation completes.</p>
      </div>
    );
  }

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

  const computedTotal = result.criterionScores.reduce((s, cs) => s + (cs.overridden ? cs.overriddenScore! : cs.score), 0);
  const displayTotal = result.totalScore;
  const totalWasOverridden = displayTotal !== computedTotal;
  const pct = (displayTotal / result.totalMaxScore) * 100;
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

      {routingInfo && <RoutingBanner text={routingInfo} />}

      {/* Score summary with editable total */}
      <div className="p-3 rounded-lg bg-muted/20 border border-border/40">
        <div className="flex items-end gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Total Score</div>
            {editing === '__total__' ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Input type="number" value={editVal} onChange={e => setEditVal(e.target.value)}
                    className="w-16 h-8 text-sm bg-background font-mono" min={0} max={result.totalMaxScore} autoFocus />
                  <span className="text-muted-foreground text-sm">/ {result.totalMaxScore}</span>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-success" onClick={() => saveTotal(result.totalMaxScore, computedTotal)}><Check className="w-3.5 h-3.5" /></Button>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground" onClick={cancelEdit}><X className="w-3.5 h-3.5" /></Button>
                </div>
                <input
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder="Reason for override (optional)"
                  className="w-full rounded border border-border/50 bg-muted/30 px-2 py-1 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            ) : (
              <div className="flex items-baseline gap-1.5">
                <span className={`text-3xl font-display font-bold ${scoreColor}`}>{displayTotal}</span>
                <span className="text-muted-foreground text-sm">/ {result.totalMaxScore}</span>
                <button onClick={() => { setEditing('__total__'); setEditVal(String(displayTotal)); setReason(''); }}
                  className="ml-1 text-muted-foreground hover:text-primary"><Edit3 className="w-3 h-3" /></button>
                {totalWasOverridden && <span className="text-[10px] text-primary font-mono ml-1">overridden</span>}
              </div>
            )}
            {editing !== '__total__' && (
              <div className="mt-1.5 h-1.5 w-28 bg-muted rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            )}
          </div>
          {editing !== '__total__' && (
            <div className="ml-auto text-right">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</div>
              <div className="text-xl font-mono font-bold text-foreground">{(result.confidenceScore * 100).toFixed(0)}%</div>
            </div>
          )}
        </div>
      </div>

      {/* Criteria with inline override + reason */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-muted-foreground">Criterion Breakdown</h3>
        {result.criterionScores.map(cs => {
          const display = cs.overridden ? cs.overriddenScore! : cs.score;
          const isEditing = editing === cs.criterionId;
          return (
            <div key={cs.criterionId} className={`p-2.5 rounded-md border ${isEditing ? 'bg-primary/5 border-primary/30' : 'bg-muted/15 border-border/30'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-foreground">{cs.criterionName}</span>
                <div className="flex items-center gap-2">
                  {cs.overridden && !isEditing && <span className="text-[10px] text-primary font-mono">overridden</span>}
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <Input type="number" value={editVal} onChange={e => setEditVal(e.target.value)}
                        className="w-14 h-6 text-xs bg-background" min={0} max={cs.maxMarks} autoFocus />
                      <span className="text-xs text-muted-foreground">/{cs.maxMarks}</span>
                      <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-success"
                        onClick={() => saveCriterion(cs.criterionId, cs.criterionName, cs.maxMarks, cs.score)}><Check className="w-3 h-3" /></Button>
                      <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-muted-foreground"
                        onClick={cancelEdit}><X className="w-3 h-3" /></Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-mono font-semibold text-foreground">{display}/{cs.maxMarks}</span>
                      <button onClick={() => { setEditing(cs.criterionId); setEditVal(String(display)); setReason(''); }}
                        className="text-muted-foreground hover:text-primary">
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{cs.reasoning}</p>
              {isEditing && (
                <input
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder="Reason for override (optional)"
                  className="mt-2 w-full rounded border border-border/50 bg-muted/30 px-2 py-1 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring"
                />
              )}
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
      isUnsupported ? 'bg-warning/5 border-warning/30 text-warning' : 'bg-accent/5 border-accent/30 text-accent'
    }`}>
      <GitBranch className="w-3.5 h-3.5 shrink-0" />
      <span>{text}</span>
    </div>
  );
}
