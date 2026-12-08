import * as React from "react";
import { AttendanceStatus } from "@prisma/client";
import {
  ClipboardCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";
import { StudentAttendanceData } from "@/services/attendance";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface StudentAttendanceViewProps {
  data: StudentAttendanceData;
}

const STATUS_BADGE: Record<
  AttendanceStatus,
  { label: string; badgeClass: string }
> = {
  PRESENT: {
    label: "Present",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  LATE: {
    label: "Late",
    badgeClass:
      "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  EXCUSED: {
    label: "Excused",
    badgeClass:
      "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  ABSENT: {
    label: "Absent",
    badgeClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
};

export function StudentAttendanceView({ data }: StudentAttendanceViewProps) {
  const { stats, sessions } = data;

  return (
    <div className="space-y-6">
      {stats.isLowAttendance && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-foreground flex items-start gap-3 text-xs"
        >
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold text-rose-700 dark:text-rose-300">
              Low Attendance Warning ({stats.percentage}%)
            </p>
            <p className="text-muted">
              Your attendance in {data.courseCode} (Section {data.sectionName})
              is currently below the 75% threshold. Please attend upcoming
              classes regularly.
            </p>
          </div>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Attendance Rate"
          value={stats.total === 0 ? "—" : `${stats.percentage}%`}
          icon={ClipboardCheck}
          subtext={`Section ${data.sectionName}`}
          className={
            stats.isLowAttendance ? "border-rose-500/30 bg-rose-500/5" : ""
          }
        />
        <StatCard
          label="Classes Attended"
          value={`${stats.attended} / ${stats.total}`}
          icon={CheckCircle2}
          subtext="Present, Late & Excused"
        />
        <StatCard
          label="Late / Excused"
          value={`${stats.late} / ${stats.excused}`}
          icon={Clock}
          subtext="Late • Excused count"
        />
        <StatCard
          label="Absences"
          value={stats.absent}
          icon={XCircle}
          subtext="Unexcused absences"
        />
      </div>

      {/* Session History */}
      {sessions.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No Attendance Recorded Yet"
          description="Your instructor has not recorded any class attendance sessions for your section yet."
        />
      ) : (
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
            <h2 className="text-base font-bold text-foreground">
              Session History — Section {data.sectionName}
            </h2>
            <span className="text-xs text-muted">
              {sessions.length} session(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted/60 text-muted uppercase text-[11px] font-semibold border-b border-border">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Session</th>
                  <th className="py-2.5 px-3">Topic</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {sessions.map((s) => {
                  const badge = s.status ? STATUS_BADGE[s.status] : null;
                  return (
                    <tr key={s.sessionId} className="hover:bg-surface-muted/20">
                      <td className="py-3 px-3 font-medium text-foreground whitespace-nowrap">
                        {formatDhaka(`${s.date}T00:00:00.000Z`, "short")}
                      </td>
                      <td className="py-3 px-3 font-mono text-muted">
                        #{s.sessionNo}
                      </td>
                      <td className="py-3 px-3 text-foreground">
                        {s.topic || "Regular Class Session"}
                      </td>
                      <td className="py-3 px-3">
                        {badge ? (
                          <span
                            className={cn(
                              "inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold",
                              badge.badgeClass
                            )}
                          >
                            {badge.label}
                          </span>
                        ) : (
                          <span className="text-muted">Not marked</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted">
                        {s.note || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
