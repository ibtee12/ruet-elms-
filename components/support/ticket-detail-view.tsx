"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TicketStatus } from "@prisma/client";
import { toast } from "sonner";
import {
  ArrowLeft,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  User as UserIcon,
} from "lucide-react";
import { SupportTicketDetailData } from "@/services/support";
import {
  replySupportTicketAction,
  updateSupportTicketStatusAction,
} from "@/actions/support";
import { Button } from "@/components/ui/button";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface TicketDetailViewProps {
  ticket: SupportTicketDetailData;
}

const STATUS_ACTIONS: Array<{
  value: TicketStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: "OPEN",
    label: "Open",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  {
    value: "IN_PROGRESS",
    label: "In Progress",
    activeClass: "bg-sky-600 text-white border-sky-600",
  },
  {
    value: "RESOLVED",
    label: "Resolved",
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
];

export function TicketDetailView({ ticket }: TicketDetailViewProps) {
  const router = useRouter();
  const [replyBody, setReplyBody] = React.useState("");
  const [isReplying, setIsReplying] = React.useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);

  const handleStatusChange = async (nextStatus: TicketStatus) => {
    if (nextStatus === ticket.status) return;
    setIsUpdatingStatus(true);
    try {
      await updateSupportTicketStatusAction({
        ticketId: ticket.id,
        status: nextStatus,
      });
      toast.success(`Ticket #${ticket.ticketNo} updated to ${nextStatus}.`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update ticket status."
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyBody.trim()) return;

    setIsReplying(true);
    try {
      await replySupportTicketAction({
        ticketId: ticket.id,
        body: replyBody,
      });
      setReplyBody("");
      toast.success("Reply posted.");
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to post reply.");
    } finally {
      setIsReplying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/support"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Support Portal</span>
        </Link>
      </div>

      {/* Ticket Header Card */}
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                #{ticket.ticketNo}
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-muted text-foreground border border-border">
                {ticket.category}
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-muted text-muted border border-border">
                Priority: {ticket.priority}
              </span>
            </div>

            <h1 className="text-xl font-bold text-foreground">
              {ticket.subject}
            </h1>

            <p className="text-xs text-muted">
              Submitted by{" "}
              <strong className="text-foreground">
                {ticket.createdByName}
              </strong>{" "}
              ({ticket.createdByEmail}) • {formatDhaka(ticket.createdAt)}
              {ticket.resolvedAt &&
                ` • Resolved ${formatDhaka(ticket.resolvedAt)}`}
            </p>
          </div>

          {/* Status Indicator / Admin Controls */}
          <div className="shrink-0 space-y-2">
            {ticket.isAdmin ? (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted block">
                  Ticket Status
                </span>
                <div className="flex items-center gap-1.5">
                  {STATUS_ACTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isUpdatingStatus}
                      onClick={() => handleStatusChange(opt.value)}
                      className={cn(
                        "px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-60",
                        ticket.status === opt.value
                          ? opt.activeClass
                          : "border-border bg-surface text-muted hover:text-foreground"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold",
                  ticket.status === "RESOLVED"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    : ticket.status === "IN_PROGRESS"
                      ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                )}
              >
                {ticket.status === "RESOLVED" ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : ticket.status === "IN_PROGRESS" ? (
                  <Clock className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                <span>{ticket.status.replace("_", " ")}</span>
              </span>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-border">
          <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
            {ticket.description}
          </p>
        </div>
      </div>

      {/* Conversation Thread */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs space-y-5">
        <h2 className="text-base font-bold text-foreground pb-3 border-b border-border">
          Conversation ({ticket.messages.length})
        </h2>

        {ticket.messages.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center">
            No replies yet. Add a message below to follow up.
          </p>
        ) : (
          <div className="space-y-4">
            {ticket.messages.map((msg) => {
              const isStaff =
                msg.authorRole === "DEPT_ADMIN" ||
                msg.authorRole === "SUPER_ADMIN";

              return (
                <div
                  key={msg.id}
                  className={cn(
                    "p-4 rounded-xl border space-y-2",
                    isStaff
                      ? "border-primary/25 bg-primary/5"
                      : "border-border bg-surface-muted/40"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <UserIcon className="w-3.5 h-3.5 text-primary" />
                      <span className="font-bold text-foreground">
                        {msg.authorName}
                      </span>
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-surface border border-border text-muted">
                        {msg.authorRole.replace("_", " ")}
                      </span>
                    </div>
                    <span className="text-[11px] text-muted">
                      {formatDhaka(msg.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                    {msg.body}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Reply Form */}
        <form
          onSubmit={handleReplySubmit}
          className="pt-4 border-t border-border space-y-3"
        >
          <label
            htmlFor="ticket-reply-body"
            className="block text-xs font-semibold text-foreground"
          >
            Post a Reply
          </label>
          <textarea
            id="ticket-reply-body"
            required
            rows={3}
            maxLength={3000}
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            placeholder="Write your reply..."
            className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" isLoading={isReplying}>
              <Send className="w-4 h-4" />
              <span>Send Reply</span>
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
