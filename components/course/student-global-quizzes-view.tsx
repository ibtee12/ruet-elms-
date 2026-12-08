"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  StudentGlobalQuizzesData,
  StudentGlobalQuizStatus,
} from "@/services/global-hubs";
import { StatCard } from "@/components/shared/stat-card";
import { StatusChip } from "@/components/shared/status-chip";
import { DeadlineChip } from "@/components/shared/deadline-chip";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDhaka } from "@/lib/datetime";
import {
  HelpCircle,
  Clock,
  CheckCircle2,
  Calendar,
  Search,
  ArrowRight,
  PlayCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface StudentGlobalQuizzesViewProps {
  data: StudentGlobalQuizzesData;
}

type StatusFilter = "ALL" | StudentGlobalQuizStatus;

export function StudentGlobalQuizzesView({
  data,
}: StudentGlobalQuizzesViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [courseFilter, setCourseFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.quizzes.filter((quiz) => {
      if (statusFilter !== "ALL" && quiz.status !== statusFilter) return false;
      if (courseFilter !== "ALL" && quiz.offeringId !== courseFilter) {
        return false;
      }
      if (q) {
        const matches =
          quiz.title.toLowerCase().includes(q) ||
          quiz.courseCode.toLowerCase().includes(q) ||
          quiz.courseTitle.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [data.quizzes, statusFilter, courseFilter, searchQuery]);

  if (data.quizzes.length === 0) {
    return (
      <EmptyState
        icon={HelpCircle}
        title="No Published Quizzes Available"
        description="Published quizzes across your enrolled courses will appear here once your instructors schedule them."
        action={{ label: "View My Courses", href: "/courses" }}
      />
    );
  }

  const tabs: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "ALL", label: "All Quizzes", count: data.totalCount },
    { key: "OPEN", label: "Open Now", count: data.openCount },
    { key: "UPCOMING", label: "Upcoming", count: data.upcomingCount },
    { key: "CLOSED", label: "Closed", count: data.closedCount },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Quizzes"
          value={data.totalCount}
          icon={HelpCircle}
          subtext="Across enrolled courses"
        />
        <StatCard
          label="Open Now"
          value={data.openCount}
          icon={PlayCircle}
          subtext="Available for attempt"
        />
        <StatCard
          label="Upcoming"
          value={data.upcomingCount}
          icon={Calendar}
          subtext="Scheduled ahead"
        />
        <StatCard
          label="Closed"
          value={data.closedCount}
          icon={CheckCircle2}
          subtext="Past closing window"
        />
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors",
                statusFilter === tab.key
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-surface border border-border text-muted hover:text-foreground"
              )}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filter by course"
            className="px-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">All Courses</option>
            {data.courses.map((c) => (
              <option key={c.offeringId} value={c.offeringId}>
                {c.courseCode} — {c.courseTitle}
              </option>
            ))}
          </select>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search quizzes..."
              aria-label="Search quizzes"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
      </div>

      {/* Quiz List */}
      {filteredQuizzes.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No Matching Quizzes"
          description="Try clearing the course or status filters to see all available quizzes."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredQuizzes.map((quiz) => {
            const statusChipType =
              quiz.status === "OPEN"
                ? "published"
                : quiz.status === "UPCOMING"
                  ? "submitted"
                  : "archived";
            const statusLabel =
              quiz.status === "OPEN"
                ? "Open"
                : quiz.status === "UPCOMING"
                  ? "Upcoming"
                  : "Closed";

            return (
              <div
                key={quiz.id}
                className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-mono font-bold text-xs uppercase px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                      {quiz.courseCode}
                    </span>
                    <div className="flex items-center gap-2">
                      <StatusChip
                        status={statusChipType}
                        customLabel={statusLabel}
                      />
                      {quiz.status !== "CLOSED" && (
                        <DeadlineChip
                          deadline={
                            quiz.status === "UPCOMING"
                              ? quiz.startAt
                              : quiz.endAt
                          }
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-foreground line-clamp-1">
                      {quiz.title}
                    </h3>
                    <p className="text-xs text-muted line-clamp-1">
                      {quiz.courseTitle}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs pt-2 border-t border-border/70">
                    <div className="flex items-center gap-1.5 text-muted">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{quiz.durationMin} min</span>
                    </div>
                    <div className="text-muted">
                      Attempts:{" "}
                      <span className="font-semibold text-foreground">
                        {quiz.attemptsUsed}/{quiz.maxAttempts}
                      </span>
                    </div>
                    <div className="text-muted">
                      Best:{" "}
                      <span className="font-semibold text-foreground">
                        {quiz.bestScore !== null
                          ? `${quiz.bestScore}/${quiz.totalMarks}`
                          : `— / ${quiz.totalMarks}`}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-muted">
                    Window: {formatDhaka(quiz.startAt)} →{" "}
                    {formatDhaka(quiz.endAt)}
                  </p>
                </div>

                <div className="pt-3 border-t border-border/70 flex items-center justify-between">
                  <Link
                    href={`/courses/${quiz.offeringId}/quizzes`}
                    className="text-xs text-muted hover:text-foreground transition-colors"
                  >
                    Course Quizzes
                  </Link>

                  <Link
                    href={quiz.href}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary-hover text-xs font-semibold transition-colors"
                  >
                    <span>
                      {quiz.hasInProgressAttempt
                        ? "Resume Quiz"
                        : quiz.status === "OPEN" &&
                            quiz.attemptsUsed < quiz.maxAttempts
                          ? "Open Quiz"
                          : "View Details"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
