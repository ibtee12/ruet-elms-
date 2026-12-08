"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ShieldCheck,
  Star,
  CheckCircle2,
  Lock,
  Send,
} from "lucide-react";
import { StudentFeedbackStatusData } from "@/services/feedback";
import { submitCourseFeedbackAction } from "@/actions/feedback";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";

interface StudentFeedbackViewProps {
  data: StudentFeedbackStatusData;
}

interface RatingRowProps {
  label: string;
  helper: string;
  value: number;
  onChange: (val: number) => void;
}

function StarRatingRow({ label, helper, value, onChange }: RatingRowProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 border-b border-border/60 last:border-b-0">
      <div>
        <p className="text-sm font-semibold text-foreground">{label}</p>
        <p className="text-xs text-muted">{helper}</p>
      </div>
      <div
        className="inline-flex items-center gap-1"
        role="group"
        aria-label={label}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${label}: ${star} out of 5`}
            aria-pressed={value === star}
            className="p-1 rounded-lg hover:bg-surface-muted transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star
              className={cn(
                "w-5 h-5 transition-colors",
                star <= value
                  ? "fill-amber-400 text-amber-500"
                  : "text-muted/50 hover:text-amber-400"
              )}
            />
          </button>
        ))}
        <span className="ml-2 text-xs font-mono font-semibold text-foreground w-8 text-right">
          {value > 0 ? `${value}/5` : "—"}
        </span>
      </div>
    </div>
  );
}

export function StudentFeedbackView({ data }: StudentFeedbackViewProps) {
  const router = useRouter();
  const [overallRating, setOverallRating] = React.useState(0);
  const [contentRating, setContentRating] = React.useState(0);
  const [teachingRating, setTeachingRating] = React.useState(0);
  const [workloadRating, setWorkloadRating] = React.useState(0);
  const [comment, setComment] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      overallRating < 1 ||
      contentRating < 1 ||
      teachingRating < 1 ||
      workloadRating < 1
    ) {
      toast.error("Please select a 1–5 rating for all four dimensions.");
      return;
    }

    setIsSubmitting(true);
    try {
      await submitCourseFeedbackAction({
        offeringId: data.offeringId,
        overallRating,
        contentRating,
        teachingRating,
        workloadRating,
        comment: comment.trim() || undefined,
      });
      toast.success("Anonymous course feedback submitted. Thank you!");
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit feedback."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hard Anonymity Notice */}
      <div className="p-4 rounded-xl border border-primary/25 bg-primary/5 flex items-start gap-3 text-xs">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-foreground">
            100% Anonymous Course Evaluation
          </p>
          <p className="text-muted leading-relaxed">
            Your ratings and comments are stored completely separately from your
            student identity. Instructors only see aggregate averages, and
            written comments remain hidden until enough students respond.
          </p>
        </div>
      </div>

      {data.hasSubmitted ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            Feedback Already Submitted
          </h2>
          <p className="text-xs sm:text-sm text-muted max-w-md mx-auto">
            Thank you for completing <strong>{data.formTitle}</strong>. Your
            anonymous response has been recorded and duplicate submissions are
            prevented.
          </p>
        </div>
      ) : !data.isOpen ? (
        <EmptyState
          icon={Lock}
          title="Course Feedback Is Currently Closed"
          description="Your instructor has not opened the course evaluation form yet, or feedback collection has been closed."
        />
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border bg-surface p-6 sm:p-8 shadow-xs space-y-6"
        >
          <div className="pb-4 border-b border-border space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              {data.formTitle}
            </h2>
            {data.formDescription && (
              <p className="text-xs sm:text-sm text-muted">
                {data.formDescription}
              </p>
            )}
          </div>

          <div>
            <StarRatingRow
              label="Overall Course Satisfaction"
              helper="Your overall experience with this course offering"
              value={overallRating}
              onChange={setOverallRating}
            />
            <StarRatingRow
              label="Course Content & Materials"
              helper="Clarity, relevance, and organization of lectures and resources"
              value={contentRating}
              onChange={setContentRating}
            />
            <StarRatingRow
              label="Teaching & Guidance"
              helper="Clarity of instruction, responsiveness, and support"
              value={teachingRating}
              onChange={setTeachingRating}
            />
            <StarRatingRow
              label="Workload & Assessments"
              helper="Fairness of assignments, quizzes, and pacing (5 = well balanced)"
              value={workloadRating}
              onChange={setWorkloadRating}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="feedback-comment"
              className="block text-sm font-semibold text-foreground"
            >
              Written Feedback (Optional, Anonymous)
            </label>
            <textarea
              id="feedback-comment"
              rows={4}
              maxLength={2000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what worked well and what could be improved..."
              className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end pt-2 border-t border-border">
            <Button type="submit" isLoading={isSubmitting}>
              <Send className="w-4 h-4" />
              <span>Submit Anonymous Feedback</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
