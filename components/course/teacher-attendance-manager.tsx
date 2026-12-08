"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AttendanceStatus } from "@prisma/client";
import { toast } from "sonner";
import {
  CalendarPlus,
  CheckCheck,
  Download,
  Trash2,
  Save,
  AlertTriangle,
  Users,
  ClipboardCheck,
  Percent,
} from "lucide-react";
import { TeacherAttendanceData } from "@/services/attendance";
import {
  createAttendanceSessionAction,
  saveAttendanceRecordsAction,
  deleteAttendanceSessionAction,
} from "@/actions/attendance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface TeacherAttendanceManagerProps {
  data: TeacherAttendanceData;
}

const STATUS_OPTIONS: Array<{
  value: AttendanceStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: "PRESENT",
    label: "Present",
    activeClass:
      "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-600",
  },
  {
    value: "LATE",
    label: "Late",
    activeClass: "bg-amber-500 text-white border-amber-500 dark:bg-amber-600",
  },
  {
    value: "EXCUSED",
    label: "Excused",
    activeClass: "bg-sky-600 text-white border-sky-600 dark:bg-sky-600",
  },
  {
    value: "ABSENT",
    label: "Absent",
    activeClass: "bg-rose-600 text-white border-rose-600 dark:bg-rose-600",
  },
];

export function TeacherAttendanceManager({
  data,
}: TeacherAttendanceManagerProps) {
  const router = useRouter();

  const [selectedSessionId, setSelectedSessionId] = React.useState<
    string | null
  >(data.sessions[0]?.id ?? null);

  // Sync selectedSessionId when sessions change (e.g. after create/delete/section switch)
  React.useEffect(() => {
    if (
      !selectedSessionId ||
      !data.sessions.some((s) => s.id === selectedSessionId)
    ) {
      setSelectedSessionId(data.sessions[0]?.id ?? null);
    }
  }, [data.sessions, selectedSessionId]);

  const activeSession = React.useMemo(
    () => data.sessions.find((s) => s.id === selectedSessionId) ?? null,
    [data.sessions, selectedSessionId]
  );

  // Draft map for current session's records
  const [draftRecords, setDraftRecords] = React.useState<
    Record<string, { status: AttendanceStatus; note: string }>
  >({});

  React.useEffect(() => {
    if (!activeSession) {
      setDraftRecords({});
      return;
    }
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    for (const stu of data.students) {
      const existing = activeSession.recordsByStudent[stu.studentId];
      next[stu.studentId] = {
        status: existing?.status ?? "PRESENT",
        note: existing?.note ?? "",
      };
    }
    setDraftRecords(next);
  }, [activeSession, data.students]);

  // Create session form state
  const [showCreateModal, setShowCreateModal] = React.useState(false);
  const [newDate, setNewDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [newSessionNo, setNewSessionNo] = React.useState(1);
  const [newTopic, setNewTopic] = React.useState("");
  const [isCreating, setIsCreating] = React.useState(false);

  // Save & delete states
  const [isSaving, setIsSaving] = React.useState(false);
  const [deleteTargetId, setDeleteTargetId] = React.useState<string | null>(
    null
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleSectionChange = (sectionId: string) => {
    router.push(`/teach/${data.offeringId}/attendance?sectionId=${sectionId}`);
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.selectedSectionId) return;

    setIsCreating(true);
    try {
      const res = await createAttendanceSessionAction({
        offeringId: data.offeringId,
        sectionId: data.selectedSectionId,
        date: newDate,
        sessionNo: newSessionNo,
        topic: newTopic.trim() || undefined,
      });

      toast.success("Attendance session created.");
      setShowCreateModal(false);
      setNewTopic("");
      setSelectedSessionId(res.sessionId);
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create session."
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleMarkAllPresent = () => {
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    for (const stu of data.students) {
      next[stu.studentId] = {
        status: "PRESENT",
        note: draftRecords[stu.studentId]?.note ?? "",
      };
    }
    setDraftRecords(next);
  };

  const handleSaveRecords = async () => {
    if (!activeSession || data.students.length === 0) return;

    setIsSaving(true);
    try {
      const payload = data.students.map((stu) => {
        const entry = draftRecords[stu.studentId];
        return {
          studentId: stu.studentId,
          status: entry?.status ?? "PRESENT",
          note: entry?.note.trim() || undefined,
        };
      });

      const res = await saveAttendanceRecordsAction({
        offeringId: data.offeringId,
        sessionId: activeSession.id,
        records: payload,
      });

      toast.success(`Saved attendance for ${res.savedCount} student(s).`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save attendance."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await deleteAttendanceSessionAction({
        offeringId: data.offeringId,
        sessionId: deleteTargetId,
      });
      toast.success("Attendance session deleted.");
      setDeleteTargetId(null);
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete session."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (data.sections.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No Sections Configured"
        description="Add at least one section to this course offering before recording attendance."
      />
    );
  }

  return (
    <div className="space-y-6">
      {data.isArchived && (
        <div className="p-4 rounded-xl border border-warning/30 bg-warning/10 text-foreground flex items-center gap-3 text-xs">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0" />
          <span>
            This course offering is <strong>ARCHIVED</strong>. Attendance
            records are read-only.
          </span>
        </div>
      )}

      {/* Top Controls & Section Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <label
            htmlFor="attendance-section-select"
            className="text-xs font-semibold text-muted"
          >
            Section:
          </label>
          <select
            id="attendance-section-select"
            value={data.selectedSectionId ?? ""}
            onChange={(e) => handleSectionChange(e.target.value)}
            className="px-3 py-2 rounded-xl border border-border bg-surface text-xs font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {data.sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                Section {sec.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data.selectedSectionId && (
            <a
              href={`/api/teach/${data.offeringId}/attendance/export?sectionId=${data.selectedSectionId}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground transition-colors"
            >
              <Download className="w-4 h-4 text-primary" />
              <span>Export CSV</span>
            </a>
          )}

          {!data.isArchived && (
            <Button
              type="button"
              size="sm"
              onClick={() => setShowCreateModal((prev) => !prev)}
            >
              <CalendarPlus className="w-4 h-4" />
              <span>New Session</span>
            </Button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Sessions Recorded"
          value={data.summary.totalSessions}
          icon={ClipboardCheck}
          subtext={`Section ${data.selectedSectionName}`}
        />
        <StatCard
          label="Enrolled Students"
          value={data.students.length}
          icon={Users}
          subtext="Active roster"
        />
        <StatCard
          label="Section Average"
          value={`${data.summary.averagePercentage}%`}
          icon={Percent}
          subtext="Mean attendance rate"
        />
        <StatCard
          label="Below 75% Threshold"
          value={data.summary.lowAttendanceCount}
          icon={AlertTriangle}
          subtext="Students needing attention"
          className={
            data.summary.lowAttendanceCount > 0
              ? "border-rose-500/30 bg-rose-500/5"
              : ""
          }
        />
      </div>

      {/* Create New Session Inline Card */}
      {showCreateModal && !data.isArchived && (
        <form
          onSubmit={handleCreateSession}
          className="rounded-2xl border border-primary/30 bg-surface p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">
              Create Attendance Session (Section {data.selectedSectionName})
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="text-xs text-muted hover:text-foreground"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              type="date"
              required
              label="Class Date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />
            <Input
              type="number"
              min={1}
              max={10}
              required
              label="Session #"
              helperText="Use 2 if two classes occurred on the same date."
              value={newSessionNo}
              onChange={(e) => setNewSessionNo(Number(e.target.value))}
            />
            <Input
              type="text"
              label="Lecture Topic (Optional)"
              placeholder="e.g. Dynamic Programming"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="submit" size="sm" isLoading={isCreating}>
              Create Session
            </Button>
          </div>
        </form>
      )}

      {/* Main Content: Session Selector + Roster Table */}
      {data.sessions.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No Attendance Sessions Yet"
          description="Create your first attendance session for this section to start marking student attendance."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Sessions List */}
          <div className="lg:col-span-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted px-1">
              Class Sessions ({data.sessions.length})
            </h3>
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {data.sessions.map((sess) => {
                const isSelected = sess.id === activeSession?.id;
                const markedCount = Object.keys(sess.recordsByStudent).length;
                return (
                  <div
                    key={sess.id}
                    className={cn(
                      "rounded-xl border p-3.5 transition-all cursor-pointer flex items-start justify-between gap-2",
                      isSelected
                        ? "border-primary bg-primary/5 shadow-xs"
                        : "border-border bg-surface hover:bg-surface-muted/40"
                    )}
                    onClick={() => setSelectedSessionId(sess.id)}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground">
                          {formatDhaka(`${sess.date}T00:00:00.000Z`, "short")}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-muted text-muted">
                          #{sess.sessionNo}
                        </span>
                      </div>
                      <p className="text-xs text-muted truncate">
                        {sess.topic || "Regular Class Session"}
                      </p>
                      <p className="text-[11px] text-muted">
                        Marked: {markedCount}/{data.students.length} •{" "}
                        {sess.recordedByName}
                      </p>
                    </div>

                    {!data.isArchived && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetId(sess.id);
                        }}
                        aria-label={`Delete session ${sess.date} #${sess.sessionNo}`}
                        className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Bulk Marking Table */}
          <div className="lg:col-span-8 rounded-2xl border border-border bg-surface p-5 shadow-xs space-y-4">
            {activeSession && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">
                      Roll Call —{" "}
                      {formatDhaka(
                        `${activeSession.date}T00:00:00.000Z`,
                        "short"
                      )}{" "}
                      (Session #{activeSession.sessionNo})
                    </h3>
                    <p className="text-xs text-muted">
                      {activeSession.topic || "No topic specified"}
                    </p>
                  </div>

                  {!data.isArchived && data.students.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleMarkAllPresent}
                      >
                        <CheckCheck className="w-4 h-4 text-primary" />
                        <span>Mark All Present</span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        isLoading={isSaving}
                        onClick={handleSaveRecords}
                      >
                        <Save className="w-4 h-4" />
                        <span>Save Attendance</span>
                      </Button>
                    </div>
                  )}
                </div>

                {data.students.length === 0 ? (
                  <p className="text-xs text-muted py-6 text-center">
                    No actively enrolled students in Section{" "}
                    {data.selectedSectionName}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-muted/60 text-muted uppercase text-[11px] font-semibold border-b border-border">
                        <tr>
                          <th className="py-2.5 px-3">Student</th>
                          <th className="py-2.5 px-3">Overall %</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {data.students.map((stu) => {
                          const current = draftRecords[stu.studentId] ?? {
                            status: "PRESENT" as AttendanceStatus,
                            note: "",
                          };
                          return (
                            <tr
                              key={stu.studentId}
                              className="hover:bg-surface-muted/20"
                            >
                              <td className="py-3 px-3">
                                <div className="font-semibold text-foreground">
                                  {stu.name}
                                </div>
                                <div className="text-[11px] font-mono text-muted">
                                  {stu.rollNo}
                                </div>
                              </td>

                              <td className="py-3 px-3">
                                <span
                                  className={cn(
                                    "font-bold tabular-nums",
                                    stu.stats.isLowAttendance
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-foreground"
                                  )}
                                >
                                  {stu.stats.percentage}%
                                </span>
                                <span className="block text-[10px] text-muted">
                                  {stu.stats.attended}/{stu.stats.total}
                                </span>
                              </td>

                              <td className="py-3 px-3">
                                <div className="flex flex-wrap gap-1">
                                  {STATUS_OPTIONS.map((opt) => {
                                    const isActive =
                                      current.status === opt.value;
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        disabled={data.isArchived}
                                        onClick={() =>
                                          setDraftRecords((prev) => ({
                                            ...prev,
                                            [stu.studentId]: {
                                              ...current,
                                              status: opt.value,
                                            },
                                          }))
                                        }
                                        className={cn(
                                          "px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-60",
                                          isActive
                                            ? opt.activeClass
                                            : "border-border bg-surface text-muted hover:text-foreground"
                                        )}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>

                              <td className="py-3 px-3 min-w-[140px]">
                                <input
                                  type="text"
                                  disabled={data.isArchived}
                                  placeholder="Optional note..."
                                  value={current.note}
                                  onChange={(e) =>
                                    setDraftRecords((prev) => ({
                                      ...prev,
                                      [stu.studentId]: {
                                        ...current,
                                        note: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-xs text-foreground placeholder:text-muted/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetId(null);
        }}
        title="Delete Attendance Session?"
        description="This will permanently remove this session and all student attendance records for it."
        confirmLabel="Delete Session"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleDeleteSession}
      />
    </div>
  );
}
