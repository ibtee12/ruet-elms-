"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Star,
  Users,
  BookOpen,
  GraduationCap,
  Scale,
  Lock,
  Unlock,
  Save,
  ShieldAlert,
  MessageSquare,
} from "lucide-react";
import { TeacherFeedbackSummaryData } from "@/services/feedback";
import {
  saveFeedbackFormAction,
  toggleFeedbackFormOpenAction,
} from "@/actions/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/shared/stat-card";

interface TeacherFeedbackViewProps {
  data: TeacherFeedbackSummaryData;
}

function formatScore(val: number | null): string {
  return val !== null ? `${val} / 5` : "—";
}

export function TeacherFeedbackView({ data }: TeacherFeedbackViewProps) {
  const router = useRouter();
  const [title, setTitle] = React.useState(data.formTitle);
  const [description, setDescription] = React.useState(
    data.formDescription ?? ""
  );
  const [minResponses, setMinResponses] = React.useState(
    data.minResponsesToShowComments
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [isToggling, setIsToggling] = React.useState(false);

  const handleToggleOpen = async () => {
    setIsToggling(true);
    try {
      const next = !data.isOpen;
      await toggleFeedbackFormOpenAction({
        offeringId: data.offeringId,
        isOpen: next,
      });
      toast.success(
        next ? "Course feedback is now OPEN." : "Course feedback is now CLOSED."
      );
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to toggle feedback form."
      );
    } finally {
      setIsToggling(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await saveFeedbackFormAction({
        offeringId: data.offeringId,
        title,
        description: description.trim() || undefined,
        minResponsesToShowComments: minResponses,
      });
      toast.success("Feedback form settings saved.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save form settings."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Banner */}
      <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-foreground">
              {data.formTitle}
            </h2>
            <span
              className={
                data.isOpen
                  ? "px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-muted text-muted border border-border"
              }
            >
              {data.isOpen ? "Open for Responses" : "Closed"}
            </span>
          </div>
          <p className="text-xs text-muted">
            Students submit anonymously once. Written comments stay hidden until
            at least {data.minResponsesToShowComments} responses are collected.
          </p>
        </div>

        {!data.isArchived && (
          <Button
            type="button"
            variant={data.isOpen ? "secondary" : "primary"}
            size="sm"
            isLoading={isToggling}
            onClick={handleToggleOpen}
          >
            {data.isOpen ? (
              <>
                <Lock className="w-4 h-4" />
                <span>Close Feedback</span>
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4" />
                <span>Open Feedback</span>
              </>
            )}
          </Button>
        )}
      </div>

      {/* Aggregate Score Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          label="Responses"
          value={`${data.summary.responseCount} / ${data.enrolledCount}`}
          icon={Users}
          subtext={`${data.responseRate}% response rate`}
        />
        <StatCard
          label="Overall Score"
          value={formatScore(data.summary.overallAvg)}
          icon={Star}
          subtext="Mean satisfaction"
        />
        <StatCard
          label="Content Quality"
          value={formatScore(data.summary.contentAvg)}
          icon={BookOpen}
          subtext="Materials & structure"
        />
        <StatCard
          label="Teaching"
          value={formatScore(data.summary.teachingAvg)}
          icon={GraduationCap}
          subtext="Instruction & support"
        />
        <StatCard
          label="Workload Balance"
          value={formatScore(data.summary.workloadAvg)}
          icon={Scale}
          subtext="Assignments & pacing"
        />
      </div>

      {/* Anonymous Written Comments */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            <span>Anonymous Written Comments</span>
          </h3>
          <span className="text-xs text-muted">
            {data.summary.commentsMasked
              ? `Requires ${data.minResponsesToShowComments} responses`
              : `${data.summary.comments.length} comment(s)`}
          </span>
        </div>

        {data.summary.commentsMasked ? (
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-start gap-3 text-xs">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-foreground">
                Written Comments Protected for Anonymity
              </p>
              <p className="text-muted">
                Currently {data.summary.responseCount} response(s) received.
                Written comments will unlock automatically once{" "}
                {data.minResponsesToShowComments} students have submitted.
              </p>
            </div>
          </div>
        ) : data.summary.comments.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center">
            No written comments were included in the submitted responses.
          </p>
        ) : (
          <div className="space-y-3">
            {data.summary.comments.map((comment, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-border bg-surface-muted/40 text-sm text-foreground whitespace-pre-wrap"
              >
                {comment}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Form Configuration */}
      {!data.isArchived && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-border bg-surface p-6 shadow-xs space-y-4"
        >
          <h3 className="text-base font-bold text-foreground pb-3 border-b border-border">
            Evaluation Form Settings
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                type="text"
                required
                minLength={3}
                maxLength={150}
                label="Evaluation Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <Input
              type="number"
              required
              min={1}
              max={20}
              label="Min Responses to Show Comments"
              helperText="Privacy threshold (default 3)."
              value={minResponses}
              onChange={(e) => setMinResponses(Number(e.target.value))}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="feedback-form-description"
              className="block text-sm font-medium text-foreground"
            >
              Instructions for Students (Optional)
            </label>
            <textarea
              id="feedback-form-description"
              rows={2}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional prompt shown above the rating form..."
              className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" isLoading={isSaving}>
              <Save className="w-4 h-4" />
              <span>Save Settings</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
