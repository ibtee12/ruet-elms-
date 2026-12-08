"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { StudentGlobalGradesData } from "@/services/global-hubs";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusChip } from "@/components/shared/status-chip";
import { formatDhaka } from "@/lib/datetime";
import {
  Award,
  BookOpen,
  FileCheck2,
  HelpCircle,
  Search,
  ArrowRight,
  TrendingUp,
} from "lucide-react";

interface StudentGlobalGradesViewProps {
  data: StudentGlobalGradesData;
}

export function StudentGlobalGradesView({
  data,
}: StudentGlobalGradesViewProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.courses;
    return data.courses.filter(
      (c) =>
        c.courseCode.toLowerCase().includes(q) ||
        c.courseTitle.toLowerCase().includes(q) ||
        c.term.toLowerCase().includes(q)
    );
  }, [data.courses, searchQuery]);

  if (data.courses.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No Enrolled Courses Yet"
        description="Once you enroll in published courses and receive grades for assignments or quizzes, your academic performance will appear here."
        action={{ label: "Browse / Join Courses", href: "/courses" }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Enrolled Courses"
          value={data.totalCourses}
          icon={BookOpen}
          subtext="Published active offerings"
        />
        <StatCard
          label="Overall Average"
          value={
            data.overallAveragePercent !== null
              ? `${data.overallAveragePercent}%`
              : "—"
          }
          icon={Award}
          subtext="Across graded assessments"
        />
        <StatCard
          label="Graded Assignments"
          value={data.totalGradedAssignments}
          icon={FileCheck2}
          subtext="Evaluated submissions"
        />
        <StatCard
          label="Completed Quizzes"
          value={data.totalCompletedQuizzes}
          icon={HelpCircle}
          subtext="Submitted quiz assessments"
        />
      </div>

      {/* Course Grade Cards */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-base font-bold text-foreground">
            Grades by Course
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter courses by code or title..."
              aria-label="Filter courses"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No Matching Courses"
            description="No enrolled courses match your current search query."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCourses.map((course) => (
              <div
                key={course.offeringId}
                className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-xs uppercase px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                      {course.courseCode}
                    </span>
                    <span className="text-[11px] text-muted">{course.term}</span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-foreground line-clamp-1">
                      {course.courseTitle}
                    </h3>
                    {course.teachers.length > 0 && (
                      <p className="text-xs text-muted mt-0.5 line-clamp-1">
                        {course.teachers.join(", ")}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border/70 text-xs">
                    <div className="p-2 rounded-lg bg-surface-muted/60">
                      <span className="text-[10px] text-muted block">
                        Overall
                      </span>
                      <span className="font-bold text-foreground tabular-nums">
                        {course.overallPercent !== null
                          ? `${course.overallPercent}%`
                          : "—"}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-surface-muted/60">
                      <span className="text-[10px] text-muted block">
                        Assignments
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {course.assignmentAvgPercent !== null
                          ? `${course.assignmentAvgPercent}%`
                          : "—"}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-surface-muted/60">
                      <span className="text-[10px] text-muted block">
                        Quizzes
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {course.quizAvgPercent !== null
                          ? `${course.quizAvgPercent}%`
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-border/70 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 text-muted">
                    <TrendingUp className="w-3.5 h-3.5 text-primary" />
                    <span>{course.progressPercent}% materials done</span>
                  </span>
                  <Link
                    href={`/courses/${course.offeringId}/grades`}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <span>View Breakdown</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Graded Assignments */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/70">
          <h2 className="text-base font-bold text-foreground">
            Recent Graded Assignments
          </h2>
          <span className="text-xs text-muted">
            Latest {data.recentGrades.length} item(s)
          </span>
        </div>

        {data.recentGrades.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center">
            No graded assignments yet.
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {data.recentGrades.map((item) => (
              <div
                key={item.submissionId}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                      {item.courseCode}
                    </span>
                    <Link
                      href={`/courses/${item.offeringId}/assignments/${item.assignmentId}`}
                      className="text-sm font-semibold text-foreground hover:text-primary transition-colors truncate"
                    >
                      {item.assignmentTitle}
                    </Link>
                    <StatusChip status="graded" />
                  </div>
                  <p className="text-xs text-muted">
                    Graded {formatDhaka(item.gradedAt)}
                    {item.feedback ? ` • "${item.feedback}"` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="text-sm font-bold text-foreground tabular-nums">
                      {item.finalMarks} / {item.maxMarks}
                    </span>
                    {item.finalMarks !== item.rawMarks && (
                      <span className="block text-[10px] text-muted">
                        Raw: {item.rawMarks}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/courses/${item.offeringId}/grades`}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Course Grades
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
