import { BatchEvaluationRow } from '@/types/exam';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface Props {
  rows: BatchEvaluationRow[];
  onRunBatch: () => void;
  canRunBatch: boolean;
  filter: "all" | "review_required" | "low_confidence" | "overridden" | "failed";
  setFilter: (v: "all" | "review_required" | "low_confidence" | "overridden" | "failed") => void;
  reviewCategoryFilter: string;
  setReviewCategoryFilter: (v: string) => void;
  onOpenDetail: (evaluationId: number | null | undefined) => void;
}

function reviewCategoryBadgeClass(category?: string | null): string {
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

export function BatchEvaluationTable({
  rows,
  onRunBatch,
  canRunBatch,
  filter,
  setFilter,
  reviewCategoryFilter,
  setReviewCategoryFilter,
  onOpenDetail,
}: Props) {
  const categories = Array.from(
    new Set(
      rows
        .map((r) => r.reviewCategory)
        .filter((c): c is string => Boolean(c) && c !== "none")
    )
  );

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-medium text-muted-foreground">Batch Evaluation</h3>
        <Button size="sm" variant="outline" onClick={onRunBatch} disabled={!canRunBatch}>
          Evaluate All Submissions
        </Button>
      </div>

      <div className="flex items-center gap-2 text-[11px]">
        <span className="text-muted-foreground/80">Filter:</span>
        <select
          className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
          value={filter}
          onChange={(e) => setFilter(e.target.value as Props["filter"])}
        >
          <option value="all">All</option>
          <option value="review_required">Review required</option>
          <option value="low_confidence">Low confidence</option>
          <option value="overridden">Overridden</option>
          <option value="failed">Failed</option>
        </select>
        <select
          className="h-7 rounded-md border border-border bg-background px-2 text-[11px]"
          value={reviewCategoryFilter}
          onChange={(e) => setReviewCategoryFilter(e.target.value)}
        >
          <option value="all">All review categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="rounded-md border border-border overflow-hidden">
        <table className="w-full text-[11px]">
          <thead className="bg-secondary/40">
            <tr>
              <th className="text-left px-2 py-1.5">Student</th>
              <th className="text-left px-2 py-1.5">Score</th>
              <th className="text-left px-2 py-1.5">Confidence</th>
              <th className="text-left px-2 py-1.5">Needs Review</th>
              <th className="text-left px-2 py-1.5">Review Category</th>
              <th className="text-left px-2 py-1.5">Overridden</th>
              <th className="text-left px-2 py-1.5">Status</th>
              <th className="text-right px-2 py-1.5">Open Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-2 py-2 text-muted-foreground" colSpan={8}>No batch results yet.</td>
              </tr>
            ) : rows.map((r) => (
              <tr key={`${r.evaluationId ?? 'none'}-${r.submissionAnswerId}`} className="border-t border-border">
                <td className="px-2 py-1.5">{r.studentName}</td>
                <td className="px-2 py-1.5">
                  {r.status === 'completed' && r.score != null && r.maxScore != null ? `${r.score}/${r.maxScore}` : '-'}
                </td>
                <td className="px-2 py-1.5">
                  {r.status === 'completed' && r.confidence != null ? `${Math.round(r.confidence * 100)}%` : '-'}
                </td>
                <td className="px-2 py-1.5">
                  {r.status === 'completed' && r.needsReview != null ? (r.needsReview ? 'Yes' : 'No') : '-'}
                </td>
                <td className="px-2 py-1.5">
                  {r.status === 'completed' ? (
                    r.reviewCategory && r.reviewCategory !== 'none' ? (
                      <Badge variant="outline" className={`text-[9px] px-1.5 py-0 ${reviewCategoryBadgeClass(r.reviewCategory)}`}>
                        {r.reviewCategory}
                      </Badge>
                    ) : '-'
                  ) : '-'}
                </td>
                <td className="px-2 py-1.5">{r.status === 'completed' ? (r.overridden ? 'Yes' : 'No') : '-'}</td>
                <td className="px-2 py-1.5">
                  {r.status}
                </td>
                <td className="px-2 py-1.5 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onOpenDetail(r.evaluationId)}
                    disabled={r.status !== 'completed' || !r.evaluationId}
                  >
                    Open
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

