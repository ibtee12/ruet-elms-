"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Clock,
  GraduationCap,
  MapPin,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createClassScheduleAction,
  deleteClassScheduleAction,
} from "@/actions/calendar-events";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  getDhakaDateKey,
  type ManageableClassSchedule,
  type ManageableOfferingOption,
} from "@/lib/calendar-utils";

interface ClassScheduleManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  offerings: ManageableOfferingOption[];
  schedules: ManageableClassSchedule[];
}

const WEEKDAYS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
] as const;

export function ClassScheduleManager({
  open,
  onOpenChange,
  offerings,
  schedules,
}: ClassScheduleManagerProps) {
  const router = useRouter();
  const [offeringId, setOfferingId] = React.useState<string>(
    offerings[0]?.offeringId ?? ""
  );
  const [sectionId, setSectionId] = React.useState<string>("");
  const [dayOfWeek, setDayOfWeek] = React.useState<number>(0);
  const [startTime, setStartTime] = React.useState<string>("09:00");
  const [endTime, setEndTime] = React.useState<string>("10:00");
  const [room, setRoom] = React.useState<string>("");
  const [effectiveFrom, setEffectiveFrom] = React.useState<string>(() =>
    getDhakaDateKey(Date.now())
  );
  const [effectiveTo, setEffectiveTo] = React.useState<string>(() =>
    getDhakaDateKey(Date.now() + 90 * 24 * 60 * 60 * 1000)
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const [pendingDelete, setPendingDelete] =
    React.useState<ManageableClassSchedule | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  React.useEffect(() => {
    if (
      offerings.length > 0 &&
      !offerings.some((o) => o.offeringId === offeringId)
    ) {
      setOfferingId(offerings[0].offeringId);
      setSectionId("");
    }
  }, [offerings, offeringId]);

  const selectedOffering = React.useMemo(
    () => offerings.find((o) => o.offeringId === offeringId) ?? offerings[0],
    [offerings, offeringId]
  );

  if (!open) {
    return null;
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();

    if (!offeringId) {
      toast.error("Please select a course offering.");
      return;
    }

    if (startTime >= endTime) {
      toast.error("End time must be after start time.");
      return;
    }

    if (!effectiveFrom || !effectiveTo || effectiveFrom > effectiveTo) {
      toast.error("Effective end date must be on or after effective start date.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createClassScheduleAction({
        offeringId,
        sectionId: sectionId || null,
        dayOfWeek,
        startTime,
        endTime,
        room: room.trim() || null,
        effectiveFrom,
        effectiveTo,
      });

      if (!res.success) {
        toast.error(res.error);
        return;
      }

      toast.success("Weekly class slot added to timetable.");
      setRoom("");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteClassScheduleAction(pendingDelete.id);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Class schedule slot removed.");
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
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-foreground">
                  Manage Class Schedule
                </h2>
                <p className="text-xs text-muted">
                  Define weekly recurring class slots in Asia/Dhaka (UTC+6) for your course offerings and sections.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="p-2 rounded-lg text-muted hover:text-foreground hover:bg-surface-muted transition-colors"
              aria-label="Close class schedule manager"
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
                <span>Add Weekly Slot</span>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="schedule-offering"
                  className="block text-xs font-semibold text-foreground"
                >
                  Course Offering <span className="text-danger">*</span>
                </label>
                <select
                  id="schedule-offering"
                  value={offeringId}
                  onChange={(e) => {
                    setOfferingId(e.target.value);
                    setSectionId("");
                  }}
                  required
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {offerings.map((o) => (
                    <option key={o.offeringId} value={o.offeringId}>
                      {o.courseCode} — {o.courseTitle} ({o.term} {o.academicYear})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-section"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Section Scope
                  </label>
                  <select
                    id="schedule-section"
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="">All Sections (Offering-Wide)</option>
                    {selectedOffering?.sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        Section {sec.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-weekday"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Day of Week <span className="text-danger">*</span>
                  </label>
                  <select
                    id="schedule-weekday"
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    {WEEKDAYS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-start-time"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Start Time <span className="text-danger">*</span>
                  </label>
                  <input
                    id="schedule-start-time"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-end-time"
                    className="block text-xs font-semibold text-foreground"
                  >
                    End Time <span className="text-danger">*</span>
                  </label>
                  <input
                    id="schedule-end-time"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="schedule-room"
                  className="block text-xs font-semibold text-foreground"
                >
                  Room / Venue (Optional)
                </label>
                <input
                  id="schedule-room"
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="e.g., CSE 302 / Gallery 1"
                  maxLength={100}
                  className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-effective-from"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Effective From <span className="text-danger">*</span>
                  </label>
                  <input
                    id="schedule-effective-from"
                    type="date"
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-effective-to"
                    className="block text-xs font-semibold text-foreground"
                  >
                    Effective To <span className="text-danger">*</span>
                  </label>
                  <input
                    id="schedule-effective-to"
                    type="date"
                    value={effectiveTo}
                    onChange={(e) => setEffectiveTo(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl text-xs sm:text-sm bg-surface border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>

              <Button
                type="submit"
                isLoading={isSubmitting}
                className="w-full"
              >
                Add Class Slot
              </Button>
            </form>

            {/* Existing Schedules List */}
            <div className="lg:col-span-7 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">
                  Weekly Class Slots ({schedules.length})
                </h3>
              </div>

              {schedules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted">
                  <GraduationCap className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  <p className="text-sm font-semibold text-foreground">
                    No recurring class slots defined
                  </p>
                  <p className="text-xs mt-1">
                    Add weekly lecture or lab times to automatically populate student and instructor calendars.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                  {schedules.map((slot) => {
                    const dayLabel =
                      WEEKDAYS.find((d) => d.value === slot.dayOfWeek)?.label ??
                      `Day ${slot.dayOfWeek}`;

                    return (
                      <div
                        key={slot.id}
                        className="p-3.5 rounded-xl border border-border bg-surface-muted/40 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35">
                              {slot.courseCode}
                            </span>
                            <span className="text-xs font-semibold text-foreground">
                              {slot.sectionName
                                ? `Section ${slot.sectionName}`
                                : "All Sections"}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-foreground">
                            {dayLabel} • {slot.startTime} – {slot.endTime}
                          </p>
                          <p className="text-xs text-muted truncate">
                            {slot.courseTitle}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-muted pt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {slot.effectiveFrom} to {slot.effectiveTo}
                              </span>
                            </span>
                            {slot.room && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>{slot.room}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPendingDelete(slot)}
                          className="p-2 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
                          aria-label={`Delete ${slot.courseCode} ${dayLabel} ${slot.startTime}`}
                          title="Delete class slot"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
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
        title="Delete Weekly Class Slot?"
        description={
          pendingDelete
            ? `This will remove the ${
                WEEKDAYS.find((d) => d.value === pendingDelete.dayOfWeek)?.label ??
                "weekly"
              } (${pendingDelete.startTime}–${pendingDelete.endTime}) slot for ${
                pendingDelete.courseCode
              } from the academic calendar and .ics feeds.`
            : ""
        }
        confirmLabel="Delete Slot"
        isDestructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
