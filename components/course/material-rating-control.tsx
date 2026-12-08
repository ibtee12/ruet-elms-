"use client";

import * as React from "react";
import { Star, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { MaterialRatingSummary } from "@/services/material-ratings";
import { rateMaterialAction } from "@/actions/material-ratings";
import { cn } from "@/lib/utils";

interface MaterialRatingControlProps {
  materialId: string;
  initialSummary?: MaterialRatingSummary;
}

const DEFAULT_SUMMARY: MaterialRatingSummary = {
  averageRating: null,
  ratingCount: 0,
  helpfulCount: 0,
  myRating: null,
  myHelpful: false,
};

export function MaterialRatingControl({
  materialId,
  initialSummary,
}: MaterialRatingControlProps) {
  const [summary, setSummary] = React.useState<MaterialRatingSummary>(
    initialSummary ?? DEFAULT_SUMMARY
  );
  const [hoverStar, setHoverStar] = React.useState<number | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  React.useEffect(() => {
    if (initialSummary) {
      setSummary(initialSummary);
    }
  }, [initialSummary]);

  const submitRating = async (nextRating: number, nextHelpful: boolean) => {
    const prev = summary;

    // Optimistic update
    const wasRated = prev.myRating !== null;
    const prevCount = prev.ratingCount;
    const nextCount = wasRated ? prevCount : prevCount + 1;
    const prevSum = (prev.averageRating ?? 0) * prevCount;
    const nextSum = wasRated
      ? prevSum - (prev.myRating ?? 0) + nextRating
      : prevSum + nextRating;
    const nextAvg =
      nextCount > 0 ? Math.round((nextSum / nextCount) * 10) / 10 : null;
    const helpfulDelta =
      Number(nextHelpful) - Number(prev.myHelpful);

    setSummary({
      averageRating: nextAvg,
      ratingCount: nextCount,
      helpfulCount: Math.max(0, prev.helpfulCount + helpfulDelta),
      myRating: nextRating,
      myHelpful: nextHelpful,
    });

    setIsPending(true);
    try {
      const res = await rateMaterialAction({
        materialId,
        rating: nextRating,
        isHelpful: nextHelpful,
      });
      setSummary(res.summary);
    } catch (err: unknown) {
      setSummary(prev);
      toast.error(
        err instanceof Error ? err.message : "Failed to save rating."
      );
    } finally {
      setIsPending(false);
    }
  };

  const activeStars = hoverStar ?? summary.myRating ?? 0;

  return (
    <div className="flex flex-wrap items-center gap-3 pt-1.5">
      {/* 1-5 Interactive Star Selector */}
      <div
        className="inline-flex items-center gap-0.5"
        role="group"
        aria-label="Rate this material"
        onMouseLeave={() => setHoverStar(null)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeStars;
          return (
            <button
              key={star}
              type="button"
              disabled={isPending}
              onMouseEnter={() => setHoverStar(star)}
              onClick={() => submitRating(star, summary.myHelpful)}
              aria-label={`Rate ${star} out of 5 stars`}
              aria-pressed={summary.myRating === star}
              className="p-0.5 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60 transition-transform hover:scale-110"
            >
              <Star
                className={cn(
                  "w-3.5 h-3.5 transition-colors",
                  filled
                    ? "fill-amber-400 text-amber-500"
                    : "text-muted/60 hover:text-amber-400"
                )}
              />
            </button>
          );
        })}

        <span className="ml-1.5 text-[11px] text-muted tabular-nums">
          {summary.averageRating !== null
            ? `${summary.averageRating} (${summary.ratingCount})`
            : "No ratings"}
        </span>
      </div>

      {/* Helpful Toggle Pill */}
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          submitRating(summary.myRating ?? 5, !summary.myHelpful)
        }
        aria-pressed={summary.myHelpful}
        className={cn(
          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors disabled:opacity-60",
          summary.myHelpful
            ? "bg-primary/15 text-primary border-primary/30"
            : "bg-surface text-muted border-border hover:text-foreground hover:bg-surface-muted"
        )}
      >
        <ThumbsUp className="w-3 h-3" />
        <span>Helpful</span>
        <span className="tabular-nums">({summary.helpfulCount})</span>
      </button>
    </div>
  );
}
