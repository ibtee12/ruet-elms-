"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TicketCategory, TicketPriority, TicketStatus } from "@prisma/client";
import { toast } from "sonner";
import {
  LifeBuoy,
  Plus,
  Search,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  X,
} from "lucide-react";
import { SupportTicketsPortalData } from "@/services/support";
import { createSupportTicketAction } from "@/actions/support";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface SupportPortalViewProps {
  data: SupportTicketsPortalData;
}

const STATUS_BADGE: Record<
  TicketStatus,
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: "Open",
    badgeClass:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  IN_PROGRESS: {
    label: "In Progress",
    badgeClass:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  RESOLVED: {
    label: "Resolved",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
};

const PRIORITY_BADGE: Record<TicketPriority, string> = {
  LOW: "bg-surface-muted text-muted border-border",
  MEDIUM: "bg-primary/10 text-primary border-primary/20",
  HIGH: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

export function SupportPortalView({ data }: SupportPortalViewProps) {
  const router = useRouter();

  const [showCreateModal, setShowCreateModal] = React.useState(false);
  const [subject, setSubject] = React.useState("");
  const [category, setCategory] = React.useState<TicketCategory>("TECHNICAL");
  const [priority, setPriority] = React.useState<TicketPriority>("MEDIUM");
  const [description, setDescription] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [statusFilter, setStatusFilter] = React.useState<"ALL" | TicketStatus>(
    "ALL"
  );
  const [categoryFilter, setCategoryFilter] = React.useState<
    "ALL" | TicketCategory
  >("ALL");
  const [priorityFilter, setPriorityFilter] = React.useState<
    "ALL" | TicketPriority
  >("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredTickets = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.tickets.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && t.category !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== "ALL" && t.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const matches =
          t.subject.toLowerCase().includes(q) ||
          t.createdByName.toLowerCase().includes(q) ||
          String(t.ticketNo).includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [
    data.tickets,
    statusFilter,
    categoryFilter,
    priorityFilter,
    searchQuery,
  ]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await createSupportTicketAction({
        subject,
        category,
        priority,
        description,
      });
      toast.success(`Support ticket #${res.ticketNo} submitted.`);
      setShowCreateModal(false);
      setSubject("");
      setDescription("");
      router.push(`/support/${res.ticketId}`);
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit ticket."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Tickets"
          value={data.counts.total}
          icon={LifeBuoy}
          subtext={data.isAdmin ? "System-wide queue" : "Your requests"}
        />
        <StatCard
          label="Open"
          value={data.counts.open}
          icon={AlertCircle}
          subtext="Awaiting initial response"
        />
        <StatCard
          label="In Progress"
          value={data.counts.inProgress}
          icon={Clock}
          subtext="Currently being reviewed"
        />
        <StatCard
          label="Resolved"
          value={data.counts.resolved}
          icon={CheckCircle2}
          subtext="Completed requests"
        />
      </div>

      {/* Action & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | TicketStatus)
            }
            aria-label="Filter by status"
            className="px-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "ALL" | TicketCategory)
            }
            aria-label="Filter by category"
            className="px-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">All Categories</option>
            <option value="TECHNICAL">Technical</option>
            <option value="ACADEMIC">Academic</option>
            <option value="ENROLLMENT">Enrollment</option>
            <option value="ACCOUNT">Account</option>
            <option value="OTHER">Other</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as "ALL" | TicketPriority)
            }
            aria-label="Filter by priority"
            className="px-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search subject or #ticket..."
              aria-label="Search tickets"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setShowCreateModal((prev) => !prev)}
        >
          <Plus className="w-4 h-4" />
          <span>New Support Ticket</span>
        </Button>
      </div>

      {/* Create Ticket Form Card */}
      {showCreateModal && (
        <form
          onSubmit={handleCreateTicket}
          className="rounded-2xl border border-primary/30 bg-surface p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h2 className="text-base font-bold text-foreground">
              Submit a Help &amp; Support Ticket
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              aria-label="Close new ticket form"
              className="p-1 rounded-lg text-muted hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <Input
                type="text"
                required
                minLength={4}
                maxLength={150}
                label="Subject"
                placeholder="Brief summary of the issue (e.g. Unable to enroll in CSE 3205)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ticket-category"
                className="block text-sm font-medium text-foreground"
              >
                Category
              </label>
              <select
                id="ticket-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="TECHNICAL">Technical</option>
                <option value="ACADEMIC">Academic</option>
                <option value="ENROLLMENT">Enrollment</option>
                <option value="ACCOUNT">Account</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ticket-priority"
                className="block text-sm font-medium text-foreground"
              >
                Priority
              </label>
              <select
                id="ticket-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ticket-description"
              className="block text-sm font-medium text-foreground"
            >
              Description <span className="text-danger">*</span>
            </label>
            <textarea
              id="ticket-description"
              required
              minLength={10}
              maxLength={3000}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue clearly, including course code or error message if applicable..."
              className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={isSubmitting}>
              Submit Ticket
            </Button>
          </div>
        </form>
      )}

      {/* Tickets Table */}
      {filteredTickets.length === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="No Support Tickets Found"
          description={
            data.tickets.length === 0
              ? "Need help with courses, enrollment, or account access? Submit a support ticket to reach administrators."
              : "No support tickets match your active filters."
          }
        />
      ) : (
        <div className="rounded-2xl border border-border bg-surface shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/60 text-muted uppercase text-[11px] font-semibold border-b border-border">
                <tr>
                  <th className="py-3 px-4">Ticket</th>
                  {data.isAdmin && <th className="py-3 px-3">Requester</th>}
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Replies</th>
                  <th className="py-3 px-3">Updated</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredTickets.map((ticket) => {
                  const statusCfg = STATUS_BADGE[ticket.status];
                  return (
                    <tr
                      key={ticket.id}
                      className="hover:bg-surface-muted/20 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <Link
                          href={`/support/${ticket.id}`}
                          className="font-semibold text-foreground hover:text-primary transition-colors block"
                        >
                          <span className="font-mono text-primary mr-1.5">
                            #{ticket.ticketNo}
                          </span>
                          <span>{ticket.subject}</span>
                        </Link>
                      </td>

                      {data.isAdmin && (
                        <td className="py-3 px-3">
                          <div className="font-medium text-foreground">
                            {ticket.createdByName}
                          </div>
                          <div className="text-[11px] text-muted">
                            {ticket.createdByRole.replace("_", " ")}
                          </div>
                        </td>
                      )}

                      <td className="py-3 px-3 font-medium text-muted">
                        {ticket.category}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={cn(
                            "inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold",
                            PRIORITY_BADGE[ticket.priority]
                          )}
                        >
                          {ticket.priority}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={cn(
                            "inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                            statusCfg.badgeClass
                          )}
                        >
                          {statusCfg.label}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-muted">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>{ticket.messageCount}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3 text-muted whitespace-nowrap">
                        {formatDhaka(ticket.updatedAt)}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/support/${ticket.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                        >
                          <span>View</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
