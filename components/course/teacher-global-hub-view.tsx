"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { TeacherGlobalHubData } from "@/services/global-hubs";
import { StatCard } from "@/components/shared/stat-card";
import { StatusChip } from "@/components/shared/status-chip";
import { DeadlineChip } from "@/components/shared/deadline-chip";
import { EmptyState } from "@/components/shared/empty-state";
import {
  BookOpen,
  FileCheck2,
  HelpCircle,
  Award,
  ClipboardCheck,
  Search,
  ArrowRight,
  Users,
  Calendar,
} from "lucide-react";

export type TeacherHubMode = "assignments" | "quizzes" | "gradebook";

interface TeacherGlobalHubViewProps {
  mode: TeacherHubMode;
  data: TeacherGlobalHubData;
}

export function TeacherGlobalHubView({
  mode,
  data,
}: TeacherGlobalHubViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const filteredOfferings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.offerings.filter((off) => {
      if (statusFilter !== "ALL" && off.status !== statusFilter) return false;
      if (q) {
        const matches =
          off.courseCode.toLowerCase().includes(q) ||
          off.courseTitle.toLowerCase().includes(q) ||
          off.term.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [data.offerings, searchQuery, statusFilter]);

  if (data.offerings.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No Assigned Course Offerings"
        description="You are not currently assigned as an instructor or teaching assistant for any offerings."
        action={{ label: "Back to Dashboard", href: "/dashboard" }}
      />
    );
  }

  const showPendingQueue = mode === "assignments" || mode === "gradebook";

  return (
    <div className="space-y-6">
      {/* Mode-Specific Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Assigned Offerings"
          value={data.totals.offeringsCount}
          icon={BookOpen}
          subtext="Active & archived courses"
        />

        {mode === "assignments" && (
          <>
            <StatCard
              label="Total Assignments"
              value={data.totals.assignmentsCount}
              icon={FileCheck2}
              subtext="Across your courses"
            />
            <StatCard
              label="Pending Grading"
              value={data.totals.ungradedCount}
              icon={ClipboardCheck}
              subtext="Ungraded student submissions"
            />
            <StatCard
              label="Upcoming Deadlines"
              value={data.upcomingDeadlines.length}
              icon={Calendar}
              subtext="Active published assignments"
            />
          </>
        )}

        {mode === "quizzes" && (
          <>
            <StatCard
              label="Total Quizzes"
              value={data.totals.quizzesCount}
              icon={HelpCircle}
              subtext="Across your courses"
            />
            <StatCard
              label="Currently Open"
              value={data.totals.openQuizzesCount}
              icon={ClipboardCheck}
              subtext="Live quiz windows"
            />
            <StatCard
              label="Enrolled Students"
              value={data.totals.studentsCount}
              icon={Users}
              subtext="Total active seats"
            />
          </>
        )}

        {mode === "gradebook" && (
          <>
            <StatCard
              label="Enrolled Students"
              value={data.totals.studentsCount}
              icon={Users}
              subtext="Total active seats"
            />
            <StatCard
              label="Submissions to Grade"
              value={data.totals.ungradedCount}
              icon={ClipboardCheck}
              subtext="Awaiting faculty marks"
            />
            <StatCard
              label="Assessments"
              value={data.totals.assignmentsCount + data.totals.quizzesCount}
              icon={Award}
              subtext="Assignments & quizzes combined"
            />
          </>
        )}
      </div>

      {/* Course Offerings Selector Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">
            {mode === "assignments"
              ? "Manage Assignments by Course"
              : mode === "quizzes"
                ? "Manage Quizzes by Course"
                : "Open Gradebook by Course"}
          </h2>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter offerings by status"
              className="px-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search course code or title..."
                aria-label="Search course offerings"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>
        </div>

        {filteredOfferings.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No Matching Offerings"
            description="No course offerings match your current search or status filter."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredOfferings.map((off) => {
              const targetHref = `/teach/${off.id}/${mode}`;
              const actionLabel =
                mode === "assignments"
                  ? "Manage Assignments"
                  : mode === "quizzes"
                    ? "Manage Quizzes"
                    : "Open Gradebook";

              return (
                <div
                  key={off.id}
                  className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs uppercase px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                        {off.courseCode}
                      </span>
                      <StatusChip status={off.status.toLowerCase()} />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-foreground line-clamp-1">
                        {off.courseTitle}
                      </h3>
                      <p className="text-xs text-muted mt-0.5">
                        {off.term} {off.academicYear} • {off.role}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border/70 text-xs">
                      <div className="p-2 rounded-lg bg-surface-muted/60">
                        <span className="text-[10px] text-muted block">
                          Students
                        </span>
                        <span className="font-semibold text-foreground tabular-nums">
                          {off.enrolledStudentsCount}
                        </span>
                      </div>

                      {mode === "quizzes" ? (
                        <>
                          <div className="p-2 rounded-lg bg-surface-muted/60">
                            <span className="text-[10px] text-muted block">
                              Quizzes
                            </span>
                            <span className="font-semibold text-foreground tabular-nums">
                              {off.publishedQuizCount}/{off.quizCount}
                            </span>
                          </div>
                          <div className="p-2 rounded-lg bg-surface-muted/60">
                            <span className="text-[10px] text-muted block">
                              Open Now
                            </span>
                            <span className="font-semibold text-foreground tabular-nums">
                              {off.openQuizCount}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="p-2 rounded-lg bg-surface-muted/60">
                            <span className="text-[10px] text-muted block">
                              Assignments
                            </span>
                            <span className="font-semibold text-foreground tabular-nums">
                              {off.publishedAssignmentCount}/{off.assignmentCount}
                            </span>
                          </div>
                          <div className="p-2 rounded-lg bg-surface-muted/60">
                            <span className="text-[10px] text-muted block">
                              To Grade
                            </span>
                            <span className="font-semibold text-foreground tabular-nums">
                              {off.ungradedSubmissionsCount}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border/70 flex items-center justify-between text-xs">
                    <Link
                      href={`/teach/${off.id}`}
                      className="text-muted hover:text-foreground transition-colors"
                    >
                      Workspace
                    </Link>
                    <Link
                      href={targetHref}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      <span>{actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Pending Grading Queue (for Assignments & Gradebook modes) */}
      {showPendingQueue && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/70">
            <h2 className="text-base font-bold text-foreground">
              Submissions Waiting for Grading
            </h2>
            <span className="text-xs text-muted">
              {data.waitingForGrading.length} assignment(s)
            </span>
          </div>

          {data.waitingForGrading.length === 0 ? (
            <p className="text-xs text-muted py-4 text-center">
              All submitted assignments have been graded.
            </p>
          ) : (
            <div className="divide-y divide-border/60">
              {data.waitingForGrading.map((item) => (
                <div
                  key={item.assignmentId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                      {item.courseCode}
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      {item.assignmentTitle}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs shrink-0">
                    <span className="text-muted">
                      <strong className="text-foreground">
                        {item.ungradedCount}
                      </strong>{" "}
                      ungraded / {item.totalSubmissionsCount} total
                    </span>
                    <Link
                      href={`/teach/${item.offeringId}/assignments`}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      <span>Grade Now</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Upcoming Assignment Deadlines (Assignments mode) */}
      {mode === "assignments" && data.upcomingDeadlines.length > 0 && (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-foreground pb-3 border-b border-border/70">
            Upcoming Assignment Deadlines
          </h2>
          <div className="divide-y divide-border/60">
            {data.upcomingDeadlines.map((d) => (
              <div
                key={d.assignmentId}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                    {d.courseCode}
                  </span>
                  <Link
                    href={`/teach/${d.offeringId}/assignments`}
                    className="text-sm font-semibold text-foreground hover:text-primary transition-colors"
                  >
                    {d.assignmentTitle}
                  </Link>
                </div>

                <div className="flex items-center gap-3 text-xs shrink-0">
                  <span className="text-muted">
                    {d.submittedCount} / {d.enrolledCount} submitted
                  </span>
                  <DeadlineChip deadline={d.deadline} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
