import { useState } from 'react';
import { EvaluationResult } from '@/types/exam';
import { AlertTriangle, Edit3, GitBranch, Check, X, Quote, Ban, ShieldCheck, Info, BookOpen } from 'lucide-react';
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

function reviewCategoryBadgeClass(category?: string): string {
  switch (category) {
    case 'critic_inconsistency':
      return 'bg-destructive/15 text-destructive border-destructive/30';
    case 'high_score_weak_evidence':
      return 'bg-orange-500/15 text-orange-600 border-orange-500/30';
    case 'low_confidence':
    case 'answer_too_short':
      return 'bg-warning/15 text-warning border-warning/30';
    case 'rubric_unapproved':
      return 'bg-primary/15 text-primary border-primary/30';
    case 'multi_factor':
      return 'bg-destructive/20 text-destructive border-destructive/35';
    default:
      return 'bg-secondary text-secondary-foreground border-border';
  }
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
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground/40 gap-2">
        <BookOpen className="w-6 h-6" />
        <p className="text-xs">Results appear after evaluation completes.</p>
      </div>
    );
  }

  if (routingInfo?.includes('Planned for future version') && !result) {
    return (
      <div className="flex flex-col gap-4 h-full">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Evaluation Result</h2>
        <RoutingBanner routingInfo={routingInfo} />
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
  const confPct = result.confidenceScore * 100;
  const confLabel = confPct >= 85 ? 'High' : confPct >= 70 ? 'Medium' : 'Low';
  const confColor = confPct >= 85 ? 'text-success' : confPct >= 70 ? 'text-warning' : 'text-destructive';

  return (
    <div className="flex flex-col gap-3 h-full overflow-y-auto">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Evaluation Result</h2>

      {/* Routing Detail */}
      {result.routingDetail && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-md bg-primary/5 border border-primary/15 text-[11px]">
          <GitBranch className="w-3.5 h-3.5 shrink-0 text-primary mt-0.5" />
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium text-foreground">Detected: {result.routingDetail.detectedType}</span>
              <Badge variant={result.routingDetail.confidence === 'High' ? 'default' : result.routingDetail.confidence === 'Medium' ? 'secondary' : 'destructive'}
                className="text-[9px] px-1.5 py-0">
                {result.routingDetail.confidence}
              </Badge>
            </div>
            <p className="text-muted-foreground leading-snug">{result.routingDetail.reasoning}</p>
          </div>
        </div>
      )}

      {/* Review Flag */}
      {result.needsReview && (
        <div className="px-3 py-2 rounded-md bg-warning/10 border border-warning/20">
          <div className="flex items-center gap-2 text-[12px] text-warning font-medium">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> ⚠ Needs Instructor Review
            {result.reviewCategory && result.reviewCategory !== 'none' && (
              <Badge variant="outline" className={`text-[9px] px-1.5 py-0 ${reviewCategoryBadgeClass(result.reviewCategory)}`}>
                {result.reviewCategory}
              </Badge>
            )}
          </div>
          <ul className="mt-1 space-y-0.5">
            {result.reviewReasons.map((r, i) => (
              <li key={i} className="text-[11px] text-warning/80 pl-5">• {r}</li>
            ))}
          </ul>
        </div>
      )}
      {!result.needsReview && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-success/5 border border-success/15 text-[11px] text-success font-medium">
          <Check className="w-3 h-3" /> No review needed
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
              <div className={`text-lg font-mono font-semibold tabular-nums ${confColor}`}>{confPct.toFixed(0)}%</div>
              <Badge variant={confLabel === 'High' ? 'default' : confLabel === 'Medium' ? 'secondary' : 'destructive'}
                className="text-[9px] px-1.5 py-0 mt-0.5">{confLabel}</Badge>
            </div>
          )}
        </div>
      </div>

      {/* Confidence Reasons */}
      {result.confidenceDetail && (
        <div className="px-3 py-2 rounded-md bg-secondary/40 border border-border">
          <div className="flex items-center gap-1.5 mb-1">
            <Info className="w-3 h-3 text-muted-foreground" />
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Confidence Reasoning</span>
          </div>
          <ul className="space-y-0.5">
            {result.confidenceReason && (
              <li className="text-[11px] text-foreground/80 pl-4">• Primary: {result.confidenceReason}</li>
            )}
            {result.confidenceDetail.reasons.map((r, i) => (
              <li key={i} className="text-[11px] text-foreground/70 pl-4">• {r}</li>
            ))}
          </ul>
        </div>
      )}

      {result.reviewReason && (
        <div className="px-3 py-2 rounded-md bg-warning/5 border border-warning/20">
          <span className="text-[10px] uppercase tracking-wider text-warning font-medium">Review Reason</span>
          <p className="text-[11px] text-warning/80 mt-0.5">{result.reviewReason}</p>
        </div>
      )}

      {/* Criteria */}
      <div className="space-y-2">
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

              {/* Evidence */}
              {cs.evidence.length > 0 && (
                <div className="mt-1.5">
                  <div className="flex items-center gap-1 mb-0.5">
                    <Quote className="w-2.5 h-2.5 text-success" />
                    <span className="text-[10px] font-medium text-success">Extracted Evidence</span>
                  </div>
                  {cs.evidence.map((e, i) => (
                    <p key={i} className="text-[10px] text-foreground/70 italic pl-3 border-l-2 border-success/30 mb-0.5 leading-snug">
                      "{e.length > 100 ? e.substring(0, 100) + '...' : e}"
                    </p>
                  ))}
                </div>
              )}

              {/* Missing Concepts */}
              {cs.missingConcepts.length > 0 && (
                <div className="mt-1.5">
                  <div className="flex items-center gap-1 mb-0.5">
                    <Ban className="w-2.5 h-2.5 text-destructive" />
                    <span className="text-[10px] font-medium text-destructive">Missing</span>
                  </div>
                  {cs.missingConcepts.map((m, i) => (
                    <p key={i} className="text-[10px] text-destructive/70 pl-3 mb-0.5 leading-snug">• {m}</p>
                  ))}
                </div>
              )}

              {isEditing && (
                <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason for override (optional)"
                  className="mt-1.5 w-full rounded border border-input bg-background px-2 py-1 text-[11px] outline-none focus:ring-1 focus:ring-ring/30" />
              )}
            </div>
          );
        })}
      </div>

      {/* Critic / Fairness Review */}
      {result.criticReview && (
        <div>
          <h3 className="text-[11px] font-medium text-muted-foreground mb-1 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Fairness Review
          </h3>
          <div className="p-2.5 rounded-md border border-border bg-card space-y-1">
            {result.criticReview.fairnessComments.map((c, i) => (
              <p key={i} className="text-[11px] text-foreground/70 flex items-start gap-1.5">
                <Check className="w-3 h-3 text-success shrink-0 mt-px" /> {c}
              </p>
            ))}
            {result.criticReview.inconsistencyFlags.filter(f => !f.includes('No inconsistencies')).map((f, i) => (
              <p key={`f-${i}`} className="text-[11px] text-warning flex items-start gap-1.5">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-px" /> {f}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Structured Feedback */}
      {result.structuredFeedback && (
        <div>
          <h3 className="text-[11px] font-medium text-muted-foreground mb-1">Student Feedback</h3>
          <div className="p-2.5 rounded-md border border-border bg-card space-y-2">
            {result.structuredFeedback.strengths.length > 0 && (
              <div>
                <span className="text-[10px] font-medium text-success uppercase tracking-wider">Strengths</span>
                {result.structuredFeedback.strengths.map((s, i) => (
                  <p key={i} className="text-[11px] text-foreground/70 mt-0.5">✓ {s}</p>
                ))}
              </div>
            )}
            {result.structuredFeedback.weaknesses.filter(w => !w.includes('No major')).length > 0 && (
              <div>
                <span className="text-[10px] font-medium text-destructive uppercase tracking-wider">Weaknesses</span>
                {result.structuredFeedback.weaknesses.filter(w => !w.includes('No major')).map((w, i) => (
                  <p key={i} className="text-[11px] text-foreground/70 mt-0.5">✗ {w}</p>
                ))}
              </div>
            )}
            {result.structuredFeedback.suggestions.length > 0 && (
              <div>
                <span className="text-[10px] font-medium text-primary uppercase tracking-wider">Suggestions</span>
                {result.structuredFeedback.suggestions.map((s, i) => (
                  <p key={i} className="text-[11px] text-foreground/70 mt-0.5">• {s}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Applied calibration notes */}
      {result.appliedMemoryNotes && result.appliedMemoryNotes.length > 0 && (
        <div>
          <h3 className="text-[11px] font-medium text-muted-foreground mb-1">Applied Calibration Notes</h3>
          <div className="p-2.5 rounded-md border border-border bg-card space-y-1">
            {result.appliedMemoryNotes.map((n, i) => (
              <p key={i} className="text-[11px] text-foreground/70">• {n}</p>
            ))}
          </div>
        </div>
      )}

      {/* Override history */}
      {result.overrideHistory && result.overrideHistory.length > 0 && (
        <div>
          <h3 className="text-[11px] font-medium text-muted-foreground mb-1">Override History</h3>
          <div className="p-2.5 rounded-md border border-border bg-card space-y-1">
            {result.overrideHistory.map((h) => (
              <p key={h.id} className="text-[11px] text-foreground/70">
                [{new Date(h.created_at).toLocaleString()}] {h.override_scope}: {h.original_marks} → {h.new_marks} ({h.override_reason})
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RoutingBanner({ routingInfo }: { routingInfo: string }) {
  const isUnsupported = routingInfo.includes('Planned');
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-[11px] font-mono ${
      isUnsupported ? 'bg-warning/5 border-warning/20 text-warning' : 'bg-primary/5 border-primary/20 text-primary'
    }`}>
      <GitBranch className="w-3 h-3 shrink-0" />
      <span>{routingInfo}</span>
    </div>
  );
}
