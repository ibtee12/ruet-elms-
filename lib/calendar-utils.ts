export type CalendarEventType =
  | "ASSIGNMENT_DEADLINE"
  | "QUIZ_WINDOW"
  | "ANNOUNCEMENT"
  | "DEPARTMENT_EVENT"
  | "CLASS_SESSION";

export interface CalendarEvent {
  id: string;
  type: CalendarEventType;
  title: string;
  description?: string | null;
  startDate: string; // ISO UTC
  endDate?: string | null; // ISO UTC
  dhakaDateKey: string; // "YYYY-MM-DD" in Asia/Dhaka
  dhakaTimeDisplay: string;
  courseCode?: string;
  courseTitle?: string;
  offeringId?: string;
  departmentId?: string;
  location?: string | null;
  link: string;
}

export interface ManageableDepartmentOption {
  id: string;
  code: string;
  name: string;
}

export interface ManageableDepartmentEvent {
  id: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  location: string | null;
  createdByName: string;
}

export interface ExpandableClassSchedule {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  effectiveFrom: Date | string;
  effectiveTo: Date | string;
}

export interface ExpandedClassOccurrence {
  scheduleId: string;
  dhakaDateKey: string;
  startAt: Date;
  endAt: Date;
}

export interface ManageableOfferingOption {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  term: string;
  academicYear: string;
  sections: Array<{ id: string; name: string }>;
}

export interface ManageableClassSchedule {
  id: string;
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  sectionId: string | null;
  sectionName: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string | null;
  effectiveFrom: string;
  effectiveTo: string;
}

export interface UserCourseOption {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  term: string;
  academicYear: string;
}

export const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Accurately returns the calendar date string ("YYYY-MM-DD") in the Asia/Dhaka timezone.
 * Handles midnight boundaries cleanly (e.g. 23:59 vs 00:01).
 */
export function getDhakaDateKey(dateInput: Date | string | number): string {
  const date = new Date(dateInput);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

function toDateOnlyKey(input: Date | string): string {
  if (typeof input === "string" && DATE_ONLY_REGEX.test(input.trim())) {
    return input.trim();
  }
  const date = input instanceof Date ? input : new Date(input);
  return date.toISOString().slice(0, 10);
}

function toDhakaWindowKey(input: Date | string): string {
  if (typeof input === "string" && DATE_ONLY_REGEX.test(input.trim())) {
    return input.trim();
  }
  return getDhakaDateKey(input);
}

/**
 * Pure helper that expands a weekly recurring ClassSchedule into concrete UTC Date occurrences
 * matching its weekday in Asia/Dhaka (+06:00), clamped to [windowStart, windowEnd] ∩ [effectiveFrom, effectiveTo].
 */
export function expandClassScheduleOccurrences(
  schedule: ExpandableClassSchedule,
  windowStart: Date | string,
  windowEnd: Date | string
): ExpandedClassOccurrence[] {
  if (
    !Number.isInteger(schedule.dayOfWeek) ||
    schedule.dayOfWeek < 0 ||
    schedule.dayOfWeek > 6
  ) {
    return [];
  }

  const effectiveStartKey = toDateOnlyKey(schedule.effectiveFrom);
  const effectiveEndKey = toDateOnlyKey(schedule.effectiveTo);
  const windowStartKey = toDhakaWindowKey(windowStart);
  const windowEndKey = toDhakaWindowKey(windowEnd);

  const rangeStartKey =
    effectiveStartKey > windowStartKey ? effectiveStartKey : windowStartKey;
  const rangeEndKey =
    effectiveEndKey < windowEndKey ? effectiveEndKey : windowEndKey;

  if (rangeStartKey > rangeEndKey) {
    return [];
  }

  const [startY, startM, startD] = rangeStartKey.split("-").map(Number);
  const [endY, endM, endD] = rangeEndKey.split("-").map(Number);

  let cursorMs = Date.UTC(startY, startM - 1, startD);
  const endMs = Date.UTC(endY, endM - 1, endD);

  const startWeekday = new Date(cursorMs).getUTCDay();
  const offsetDays = (schedule.dayOfWeek - startWeekday + 7) % 7;
  cursorMs += offsetDays * MS_PER_DAY;

  const occurrences: ExpandedClassOccurrence[] = [];
  for (let count = 0; cursorMs <= endMs && count < 100; cursorMs += 7 * MS_PER_DAY, count++) {
    const dhakaDateKey = new Date(cursorMs).toISOString().slice(0, 10);
    const startAt = new Date(`${dhakaDateKey}T${schedule.startTime}:00+06:00`);
    const endAt = new Date(`${dhakaDateKey}T${schedule.endTime}:00+06:00`);

    if (!Number.isNaN(startAt.getTime()) && !Number.isNaN(endAt.getTime())) {
      occurrences.push({
        scheduleId: schedule.id,
        dhakaDateKey,
        startAt,
        endAt,
      });
    }
  }

  return occurrences;
}
