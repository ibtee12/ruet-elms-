"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarPlus,
  Clock,
  MapPin,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createDepartmentEventAction,
  deleteDepartmentEventAction,
} from "@/actions/calendar-events";
import { formatDhaka } from "@/lib/datetime";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import type {
  ManageableDepartmentEvent,
  ManageableDepartmentOption,
} from "@/lib/calendar-utils";

interface DeptEventsManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: ManageableDepartmentOption[];
  events: ManageableDepartmentEvent[];
}

function getDefaultDhakaDateTime(offsetHours = 0): string {
  const target = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(target);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

function toDhakaIso(localInput: string): string {
  if (!localInput) return "";
  // datetime-local uses YYYY-MM-DDTHH:mm in wall-clock Asia/Dhaka (+06:00)
  return localInput.length === 16 ? `${localInput}:00+06:00` : localInput;
}

export function DeptEventsManager({
  open,
  onOpenChange,
  departments,
  events,
}: DeptEventsManagerProps) {
  const router = useRouter();
  const [departmentId, setDepartmentId] = React.useState<string>(
    departments[0]?.id ?? ""
  );
  const [title, setTitle] = React.useState("");
  const [startLocal, setStartLocal] = React.useState(() =>
    getDefaultDhakaDateTime(1)
  );
  const [endLocal, setEndLocal] = React.useState(() =>
    getDefaultDhakaDateTime(2)
  );
  const [location, setLocation] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [pendingDelete, setPendingDelete] =
    React.useState<ManageableDepartmentEvent | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  React.useEffect(() => {
    if (departments.length > 0 && !departments.some((d) => d.id === departmentId)) {
      setDepartmentId(departments[0].id);
    }
  }, [departments, departmentId]);

  if (!open) {
    return null;
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();

    if (!departmentId) {
      toast.error("Please select a department.");
      return;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      toast.error("Title must be at least 3 characters.");
      return;
    }

    const startDate = new Date(toDhakaIso(startLocal));
    const endDate = new Date(toDhakaIso(endLocal));

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      toast.error("Please enter valid start and end timestamps.");
      return;
    }

    if (startDate.getTime() > endDate.getTime()) {
      toast.error("End time must be on or after start time.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createDepartmentEventAction({
        departmentId,
        title: trimmedTitle,
        description: description.trim() || null,
        location: location.trim() || null,
        startAt: startDate.toISOString(),
        endAt: endDate.toISOString(),
      });

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      toast.success("Department event added to academic calendar.");
      setTitle("");
      setLocation("");
      setDescription("");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteDepartmentEventAction(pendingDelete.id);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Department event removed.");
      setPendingDelete(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <div className="bg-surface border border-border rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-border bg-surface-muted/40">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-700 dark:text-violet-300 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-foreground">
                  Manage Department Events
                </h2>
                <p className="text-xs text-muted">
                  Schedule seminars, orientation sessions, and departmental notices in Asia/Dhaka (UTC+6).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="p-2 rounded-lg text-muted hover:text-foreground hover:bg-surface-muted transition-colors"
              aria-label="Close department events manager"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border overflow-y-auto flex-1">
            {/* Create Form */}
            <form
              onSubmit={handleCreate}
              className="lg:col-span-5 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <CalendarPlus className="w-4 h-4 text-primary" />
                <span>New Department Event</span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-foreground">
                  Department
                </label>
                {departments.length === 1 ? (
                  <div className="px-3 py-2 rounded-xl border border-border bg-surface-muted/60 text-xs font-semibold text-foreground">
                    {departments[0].code} — {departments[0].name}
                  </div>
                ) : (
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    required
                  >
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.code} — {dept.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="dept-event-title"
                  className="block text-xs font-semibold text-foreground"
                >
                  Event Title <span className="text-danger">*</span>
                </label>
                <input
                  id="dept-event-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., CSE Industrial Seminar 2026"
                  minLength={3}
                  maxLength={150}
                  required
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="dept-event-start"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Start (Asia/Dhaka) <span className="text-danger">*</span>
                  </label>
                  <input
                    id="dept-event-start"
                    type="datetime-local"
                    value={startLocal}
                    onChange={(e) => setStartLocal(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="dept-event-end"
                    className="block text-xs font-semibold text-foreground"
                  >
                    End (Asia/Dhaka) <span className="text-danger">*</span>
                  </label>
                  <input
                    id="dept-event-end"
                    type="datetime-local"
                    value={endLocal}
                    onChange={(e) => setEndLocal(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="dept-event-location"
                  className="block text-xs font-semibold text-foreground"
                >
                  Location (Optional)
                </label>
                <input
                  id="dept-event-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Central Auditorium / Seminar Room 204"
                  maxLength={150}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="dept-event-description"
                  className="block text-xs font-semibold text-foreground"
                >
                  Description (Optional)
                </label>
                <textarea
                  id="dept-event-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Agenda, speakers, or instructions for students and faculty..."
                  maxLength={2000}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
                />
              </div>

              <Button
                type="submit"
                isLoading={isSubmitting}
                className="w-full"
              >
                Add Department Event
              </Button>
            </form>

            {/* Existing Events List */}
            <div className="lg:col-span-7 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">
                  Scheduled Department Events ({events.length})
                </h3>
              </div>

              {events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted">
                  <Building2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-semibold text-foreground">
                    No department events scheduled
                  </p>
                  <p className="text-xs mt-1">
                    Use the form to publish seminars, workshops, or milestones visible to your department.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3.5 rounded-xl border border-border bg-surface-muted/40 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35">
                            {ev.departmentCode}
                          </span>
                          <span className="text-xs font-semibold text-muted truncate">
                            by {ev.createdByName}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-foreground">
                          {ev.title}
                        </p>
                        <p className="text-xs text-muted flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {formatDhaka(ev.startAt, "short")} –{" "}
                            {formatDhaka(ev.endAt, "short")}
                          </span>
                        </p>
                        {ev.location && (
                          <p className="text-xs text-muted flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>{ev.location}</span>
                          </p>
                        )}
                        {ev.description && (
                          <p className="text-xs text-muted/90 line-clamp-2 pt-0.5">
                            {ev.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setPendingDelete(ev)}
                        className="p-2 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
                        aria-label={`Delete ${ev.title}`}
                        title="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-3 border-t border-border bg-surface-muted/30 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title="Delete Department Event?"
        description={
          pendingDelete
            ? `This will permanently remove "${pendingDelete.title}" (${pendingDelete.departmentCode}) from the academic calendar and .ics feeds.`
            : ""
        }
        confirmLabel="Delete Event"
        isDestructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
