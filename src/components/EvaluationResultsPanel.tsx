import { useState } from 'react';
import { EvaluationResult } from '@/types/exam';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Edit3, MessageSquare, Brain, BarChart3 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface EvaluationResultsPanelProps {
  results: EvaluationResult[];
  onOverrideScore: (studentId: string, criterionId: string, newScore: number) => void;
}

export function EvaluationResultsPanel({ results, onOverrideScore }: EvaluationResultsPanelProps) {
  const [expandedStudent, setExpandedStudent] = useState<string | null>(null);
  const [editingCriterion, setEditingCriterion] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  if (results.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground/50 gap-3">
        <BarChart3 className="w-8 h-8" />
        <p className="text-sm">Evaluation results will appear here after processing.</p>
      </div>
    );
  }

  const handleSaveOverride = (studentId: string, criterionId: string, maxMarks: number) => {
    const val = parseFloat(editValue);
    if (!isNaN(val) && val >= 0 && val <= maxMarks) {
      onOverrideScore(studentId, criterionId, val);
    }
    setEditingCriterion(null);
    setEditValue('');
  };

  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto">
      <h2 className="text-lg font-display font-bold text-foreground flex items-center gap-2">
        <BarChart3 className="w-5 h-5 text-primary" />
        Evaluation Results
      </h2>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <AnimatePresence>
          {results.map(result => {
            const isExpanded = expandedStudent === result.studentId;
            const scorePercent = (result.totalScore / result.totalMaxScore) * 100;
            const scoreColor = scorePercent >= 80 ? 'text-success' : scorePercent >= 50 ? 'text-warning' : 'text-destructive';

            return (
              <motion.div
                key={result.studentId}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-lg border border-border/50 bg-gradient-card overflow-hidden shadow-card"
              >
                {/* Header */}
                <button
                  onClick={() => setExpandedStudent(isExpanded ? null : result.studentId)}
                  className="w-full p-4 text-left hover:bg-secondary/30 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-foreground">{result.studentName}</span>
                    <div className="flex items-center gap-2">
                      {result.needsReview && (
                        <Badge variant="outline" className="border-warning text-warning text-[10px] px-1.5">
                          <AlertTriangle className="w-3 h-3 mr-1" /> Review
                        </Badge>
                      )}
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </div>

                  <div className="flex items-end gap-3">
                    <span className={`text-3xl font-display font-bold ${scoreColor}`}>
                      {result.totalScore}
                    </span>
                    <span className="text-muted-foreground text-sm mb-1">/ {result.totalMaxScore}</span>
                    <div className="flex-1" />
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Confidence</div>
                      <div className="text-sm font-mono font-semibold text-foreground">{(result.confidenceScore * 100).toFixed(0)}%</div>
                    </div>
                  </div>

                  {/* Score bar */}
                  <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        scorePercent >= 80 ? 'bg-success' : scorePercent >= 50 ? 'bg-warning' : 'bg-destructive'
                      }`}
                      style={{ width: `${scorePercent}%` }}
                    />
                  </div>
                </button>

                {/* Expanded details */}
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    className="border-t border-border/30"
                  >
                    {/* Criterion breakdown */}
                    <div className="p-4 space-y-3">
                      <h4 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Score Breakdown</h4>
                      {result.criterionScores.map(cs => {
                        const isEditing = editingCriterion === `${result.studentId}-${cs.criterionId}`;
                        const displayScore = cs.overridden ? cs.overriddenScore! : cs.score;
                        return (
                          <div key={cs.criterionId} className="rounded-md bg-muted/30 p-3">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-sm font-medium text-foreground">{cs.criterionName}</span>
                              <div className="flex items-center gap-2">
                                {cs.overridden && (
                                  <span className="text-[10px] text-warning font-mono">overridden</span>
                                )}
                                {isEditing ? (
                                  <div className="flex items-center gap-1">
                                    <Input
                                      type="number"
                                      value={editValue}
                                      onChange={e => setEditValue(e.target.value)}
                                      className="w-14 h-6 text-xs bg-background"
                                      min={0}
                                      max={cs.maxMarks}
                                    />
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 px-2 text-xs text-success"
                                      onClick={() => handleSaveOverride(result.studentId, cs.criterionId, cs.maxMarks)}
                                    >
                                      Save
                                    </Button>
                                  </div>
                                ) : (
                                  <>
                                    <span className="text-sm font-mono font-semibold text-foreground">
                                      {displayScore}/{cs.maxMarks}
                                    </span>
                                    <button
                                      onClick={e => {
                                        e.stopPropagation();
                                        setEditingCriterion(`${result.studentId}-${cs.criterionId}`);
                                        setEditValue(String(displayScore));
                                      }}
                                      className="text-muted-foreground hover:text-primary transition-colors"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-muted-foreground">{cs.reasoning}</p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Concepts */}
                    <div className="px-4 pb-3">
                      <h4 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 flex items-center gap-1">
                        <Brain className="w-3 h-3" /> Extracted Concepts
                      </h4>
                      <div className="flex flex-wrap gap-1">
                        {result.extractedConcepts.map(c => (
                          <Badge key={c} variant="secondary" className="text-[10px] bg-accent/20 text-accent-foreground">
                            {c}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    {/* Critic notes */}
                    {result.disagreements.length > 0 && (
                      <div className="px-4 pb-3">
                        <h4 className="text-xs uppercase tracking-wider text-warning font-semibold mb-1">⚠ Disagreements</h4>
                        {result.disagreements.map((d, i) => (
                          <p key={i} className="text-xs text-warning/80">{d}</p>
                        ))}
                      </div>
                    )}

                    {/* Feedback */}
                    <div className="px-4 pb-4">
                      <h4 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-1 flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" /> Student Feedback
                      </h4>
                      <p className="text-xs text-foreground/80 bg-muted/20 rounded-md p-2 leading-relaxed">
                        {result.feedback}
                      </p>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
