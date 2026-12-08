import { prisma } from "@/lib/prisma";
import { OfferingTeacherRole, Role } from "@prisma/client";
import { formatDhaka } from "@/lib/datetime";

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

export interface CalendarData {
  events: CalendarEvent[];
  courses: UserCourseOption[];
  userRole: Role;
}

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

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

/**
 * Fetches all calendar events and course options accessible to the specified user.
 * - Students: only their enrolled, PUBLISHED offerings. Only published assignments and quizzes.
 * - Teachers: only their assigned offerings. Only published items (drafts excluded).
 * - Admins: department-scoped or all published offerings.
 */
export async function getCalendarData(
  userId: string,
  userRole: Role
): Promise<CalendarData> {
  const offeringIds: string[] = [];
  const studentEnrolledSectionIds: string[] = [];
  let departmentId: string | null = null;
  const courseOptions: UserCourseOption[] = [];

  const isTeacher = userRole === Role.TEACHER;
  const isStudent = userRole === Role.STUDENT;

  if (isStudent) {
    const studentProfile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: { departmentId: true },
    });
    departmentId = studentProfile?.departmentId || null;

    const enrollments = await prisma.enrollment.findMany({
      where: {
        studentId: userId,
        status: "ACTIVE",
        section: {
          offering: {
            status: "PUBLISHED",
          },
        },
      },
      include: {
        section: {
          include: {
            offering: {
              include: {
                course: true,
              },
            },
          },
        },
      },
    });

    const seenOfferings = new Set<string>();
    const seenSections = new Set<string>();
    for (const e of enrollments) {
      if (!seenSections.has(e.sectionId)) {
        seenSections.add(e.sectionId);
        studentEnrolledSectionIds.push(e.sectionId);
      }
      const off = e.section.offering;
      if (!seenOfferings.has(off.id)) {
        seenOfferings.add(off.id);
        offeringIds.push(off.id);
        courseOptions.push({
          offeringId: off.id,
          courseCode: off.course.code,
          courseTitle: off.course.title,
          term: off.term,
          academicYear: off.academicYear,
        });
      }
    }
  } else if (isTeacher) {
    const teacherProfile = await prisma.teacherProfile.findUnique({
      where: { userId },
      select: { departmentId: true },
    });
    departmentId = teacherProfile?.departmentId || null;

    const teacherOfferings = await prisma.offeringTeacher.findMany({
      where: { userId },
      include: {
        offering: {
          include: {
            course: true,
          },
        },
      },
    });

    for (const to of teacherOfferings) {
      const off = to.offering;
      offeringIds.push(off.id);
      courseOptions.push({
        offeringId: off.id,
        courseCode: off.course.code,
        courseTitle: off.course.title,
        term: off.term,
        academicYear: off.academicYear,
      });
    }
  } else if (userRole === Role.DEPT_ADMIN) {
    const adminProfile = await prisma.teacherProfile.findUnique({
      where: { userId },
      select: { departmentId: true },
    });
    departmentId = adminProfile?.departmentId || null;

    const offerings = await prisma.courseOffering.findMany({
      where: {
        course: { departmentId: departmentId || undefined },
      },
      include: { course: true },
    });

    for (const off of offerings) {
      offeringIds.push(off.id);
      courseOptions.push({
        offeringId: off.id,
        courseCode: off.course.code,
        courseTitle: off.course.title,
        term: off.term,
        academicYear: off.academicYear,
      });
    }
  } else {
    // SUPER_ADMIN
    const offerings = await prisma.courseOffering.findMany({
      where: { status: "PUBLISHED" },
      include: { course: true },
    });
    for (const off of offerings) {
      offeringIds.push(off.id);
      courseOptions.push({
        offeringId: off.id,
        courseCode: off.course.code,
        courseTitle: off.course.title,
        term: off.term,
        academicYear: off.academicYear,
      });
    }
  }

  // If user has no offerings and no department (and is not SUPER_ADMIN), return early
  if (offeringIds.length === 0 && !departmentId && userRole !== Role.SUPER_ADMIN) {
    return { events: [], courses: courseOptions, userRole };
  }

  // 1. Fetch published assignments (drafts never appear)
  const assignments =
    offeringIds.length > 0
      ? await prisma.assignment.findMany({
          where: {
            offeringId: { in: offeringIds },
            published: true,
          },
          include: {
            offering: {
              include: {
                course: { select: { code: true, title: true } },
              },
            },
          },
          orderBy: { deadline: "asc" },
        })
      : [];

  // 2. Fetch published quizzes (drafts never appear)
  const quizzes =
    offeringIds.length > 0
      ? await prisma.quiz.findMany({
          where: {
            offeringId: { in: offeringIds },
            published: true,
          },
          include: {
            offering: {
              include: {
                course: { select: { code: true, title: true } },
              },
            },
          },
          orderBy: { startAt: "asc" },
        })
      : [];

  // 3. Fetch announcements (scoped to department or user's offerings)
  const announcementWhere: {
    OR: Array<
      | { offeringId: { in: string[] } }
      | { departmentId: string }
    >;
  } = {
    OR: [],
  };

  if (offeringIds.length > 0) {
    announcementWhere.OR.push({ offeringId: { in: offeringIds } });
  }
  if (departmentId) {
    announcementWhere.OR.push({ departmentId });
  }

  const announcements = announcementWhere.OR.length > 0
    ? await prisma.announcement.findMany({
        where: announcementWhere,
        include: {
          offering: {
            include: {
              course: { select: { code: true, title: true } },
            },
          },
          department: {
            select: { code: true, name: true },
          },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  // 4. Fetch department-scoped events (SUPER_ADMIN sees all; others scoped to their department)
  const departmentEvents =
    userRole === Role.SUPER_ADMIN || departmentId
      ? await prisma.departmentEvent.findMany({
          where:
            userRole === Role.SUPER_ADMIN
              ? undefined
              : { departmentId: departmentId! },
          include: {
            department: {
              select: { code: true, name: true },
            },
          },
          orderBy: { startAt: "asc" },
        })
      : [];

  // 5. Fetch recurring class schedules scoped to offerings (and student's enrolled sections)
  const classSchedules =
    offeringIds.length > 0
      ? await prisma.classSchedule.findMany({
          where: isStudent
            ? {
                offeringId: { in: offeringIds },
                OR: [
                  { sectionId: null },
                  { sectionId: { in: studentEnrolledSectionIds } },
                ],
              }
            : { offeringId: { in: offeringIds } },
          include: {
            offering: {
              include: {
                course: { select: { code: true, title: true } },
              },
            },
            section: {
              select: { id: true, name: true },
            },
          },
          orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        })
      : [];

  const events: CalendarEvent[] = [];

  // Map assignments to events
  for (const a of assignments) {
    const link = isTeacher
      ? `/teach/${a.offeringId}/assignments/${a.id}`
      : `/courses/${a.offeringId}/assignments/${a.id}`;

    events.push({
      id: `assignment-${a.id}`,
      type: "ASSIGNMENT_DEADLINE",
      title: a.title,
      description: a.description,
      startDate: a.deadline.toISOString(),
      endDate: a.deadline.toISOString(),
      dhakaDateKey: getDhakaDateKey(a.deadline),
      dhakaTimeDisplay: `Due at ${formatDhaka(a.deadline, "time")}`,
      courseCode: a.offering.course.code,
      courseTitle: a.offering.course.title,
      offeringId: a.offeringId,
      link,
    });
  }

  // Map quizzes to events
  for (const q of quizzes) {
    const link = isTeacher
      ? `/teach/${q.offeringId}/quizzes/${q.id}`
      : `/courses/${q.offeringId}/quizzes/${q.id}`;

    const startTime = formatDhaka(q.startAt, "time");
    const endTime = formatDhaka(q.endAt, "time");

    events.push({
      id: `quiz-${q.id}`,
      type: "QUIZ_WINDOW",
      title: q.title,
      description: q.description,
      startDate: q.startAt.toISOString(),
      endDate: q.endAt.toISOString(),
      dhakaDateKey: getDhakaDateKey(q.startAt),
      dhakaTimeDisplay: `${startTime} – ${endTime} (${q.durationMin} min)`,
      courseCode: q.offering.course.code,
      courseTitle: q.offering.course.title,
      offeringId: q.offeringId,
      link,
    });
  }

  // Map announcements to events
  for (const ann of announcements) {
    const link = ann.offeringId
      ? isTeacher
        ? `/teach/${ann.offeringId}/announcements`
        : `/courses/${ann.offeringId}`
      : "/dashboard";

    const code = ann.offering?.course.code || ann.department?.code || "RUET";
    const title = ann.offering?.course.title || ann.department?.name || "Department";

    events.push({
      id: `announcement-${ann.id}`,
      type: "ANNOUNCEMENT",
      title: ann.title,
      description: ann.body,
      startDate: ann.createdAt.toISOString(),
      endDate: null,
      dhakaDateKey: getDhakaDateKey(ann.createdAt),
      dhakaTimeDisplay: `Posted at ${formatDhaka(ann.createdAt, "time")}`,
      courseCode: code,
      courseTitle: title,
      offeringId: ann.offeringId || undefined,
      link,
    });
  }

  // Map department events to calendar events
  for (const de of departmentEvents) {
    const timeDisplay =
      de.startAt.getTime() === de.endAt.getTime()
        ? formatDhaka(de.startAt, "time")
        : getDhakaDateKey(de.startAt) === getDhakaDateKey(de.endAt)
          ? `${formatDhaka(de.startAt, "time")} – ${formatDhaka(de.endAt, "time")}`
          : `${formatDhaka(de.startAt, "short")} – ${formatDhaka(de.endAt, "short")}`;

    events.push({
      id: `dept-event-${de.id}`,
      type: "DEPARTMENT_EVENT",
      title: de.title,
      description: de.description,
      startDate: de.startAt.toISOString(),
      endDate: de.endAt.toISOString(),
      dhakaDateKey: getDhakaDateKey(de.startAt),
      dhakaTimeDisplay: timeDisplay,
      courseCode: de.department.code,
      courseTitle: de.department.name,
      departmentId: de.departmentId,
      location: de.location,
      link: "/calendar",
    });
  }

  // Expand weekly class schedules over a bounded rolling window (-30d to +90d)
  const nowMs = Date.now();
  const windowStart = new Date(nowMs - 30 * MS_PER_DAY);
  const windowEnd = new Date(nowMs + 90 * MS_PER_DAY);

  for (const cs of classSchedules) {
    const occurrences = expandClassScheduleOccurrences(
      {
        id: cs.id,
        dayOfWeek: cs.dayOfWeek,
        startTime: cs.startTime,
        endTime: cs.endTime,
        effectiveFrom: cs.effectiveFrom,
        effectiveTo: cs.effectiveTo,
      },
      windowStart,
      windowEnd
    );

    const courseLink = isTeacher
      ? `/teach/${cs.offeringId}`
      : `/courses/${cs.offeringId}`;

    for (const occ of occurrences) {
      events.push({
        id: `class-${cs.id}-${occ.dhakaDateKey}`,
        type: "CLASS_SESSION",
        title: cs.section
          ? `${cs.offering.course.title} (Section ${cs.section.name})`
          : `${cs.offering.course.title} (Class)`,
        description: cs.section
          ? `Weekly class session for ${cs.offering.course.code} — Section ${cs.section.name}`
          : `Weekly class session for ${cs.offering.course.code} (All Sections)`,
        startDate: occ.startAt.toISOString(),
        endDate: occ.endAt.toISOString(),
        dhakaDateKey: occ.dhakaDateKey,
        dhakaTimeDisplay: `${formatDhaka(occ.startAt, "time")} – ${formatDhaka(occ.endAt, "time")}`,
        courseCode: cs.offering.course.code,
        courseTitle: cs.offering.course.title,
        offeringId: cs.offeringId,
        location: cs.room,
        link: courseLink,
      });
    }
  }

  // Sort events chronologically by startDate
  events.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

  return {
    events,
    courses: courseOptions,
    userRole,
  };
}

/**
 * Fetches departments and department events manageable by DEPT_ADMIN or SUPER_ADMIN.
 */
export async function getDepartmentEventsManagementData(
  userId: string,
  userRole: Role
): Promise<{
  departments: ManageableDepartmentOption[];
  events: ManageableDepartmentEvent[];
}> {
  if (userRole === Role.SUPER_ADMIN) {
    const [departments, rawEvents] = await Promise.all([
      prisma.department.findMany({
        where: { isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { code: "asc" },
      }),
      prisma.departmentEvent.findMany({
        include: {
          department: { select: { code: true, name: true } },
          createdBy: { select: { name: true } },
        },
        orderBy: { startAt: "asc" },
      }),
    ]);

    return {
      departments,
      events: rawEvents.map((ev) => ({
        id: ev.id,
        departmentId: ev.departmentId,
        departmentCode: ev.department.code,
        departmentName: ev.department.name,
        title: ev.title,
        description: ev.description,
        startAt: ev.startAt.toISOString(),
        endAt: ev.endAt.toISOString(),
        location: ev.location,
        createdByName: ev.createdBy.name,
      })),
    };
  }

  if (userRole === Role.DEPT_ADMIN) {
    const profile = await prisma.teacherProfile.findUnique({
      where: { userId },
      select: {
        departmentId: true,
        department: { select: { id: true, code: true, name: true } },
      },
    });

    if (!profile) {
      return { departments: [], events: [] };
    }

    const rawEvents = await prisma.departmentEvent.findMany({
      where: { departmentId: profile.departmentId },
      include: {
        department: { select: { code: true, name: true } },
        createdBy: { select: { name: true } },
      },
      orderBy: { startAt: "asc" },
    });

    return {
      departments: [profile.department],
      events: rawEvents.map((ev) => ({
        id: ev.id,
        departmentId: ev.departmentId,
        departmentCode: ev.department.code,
        departmentName: ev.department.name,
        title: ev.title,
        description: ev.description,
        startAt: ev.startAt.toISOString(),
        endAt: ev.endAt.toISOString(),
        location: ev.location,
        createdByName: ev.createdBy.name,
      })),
    };
  }

  return { departments: [], events: [] };
}

/**
 * Fetches offerings and recurring class schedules manageable by Instructor, DEPT_ADMIN, or SUPER_ADMIN.
 */
export async function getClassSchedulesManagementData(
  userId: string,
  userRole: Role
): Promise<{
  offerings: ManageableOfferingOption[];
  schedules: ManageableClassSchedule[];
}> {
  if (userRole === Role.STUDENT) {
    return { offerings: [], schedules: [] };
  }

  let rawOfferings: Array<{
    id: string;
    term: string;
    academicYear: string;
    course: { code: string; title: string };
    sections: Array<{ id: string; name: string }>;
  }> = [];

  if (userRole === Role.SUPER_ADMIN) {
    rawOfferings = await prisma.courseOffering.findMany({
      where: { status: { not: "ARCHIVED" } },
      select: {
        id: true,
        term: true,
        academicYear: true,
        course: { select: { code: true, title: true } },
        sections: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      },
      orderBy: [{ createdAt: "desc" }],
    });
  } else if (userRole === Role.DEPT_ADMIN) {
    const profile = await prisma.teacherProfile.findUnique({
      where: { userId },
      select: { departmentId: true },
    });
    if (!profile) {
      return { offerings: [], schedules: [] };
    }

    rawOfferings = await prisma.courseOffering.findMany({
      where: {
        status: { not: "ARCHIVED" },
        course: { departmentId: profile.departmentId },
      },
      select: {
        id: true,
        term: true,
        academicYear: true,
        course: { select: { code: true, title: true } },
        sections: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      },
      orderBy: [{ createdAt: "desc" }],
    });
  } else if (userRole === Role.TEACHER) {
    const assignments = await prisma.offeringTeacher.findMany({
      where: {
        userId,
        role: OfferingTeacherRole.INSTRUCTOR,
        offering: { status: { not: "ARCHIVED" } },
      },
      select: {
        offering: {
          select: {
            id: true,
            term: true,
            academicYear: true,
            course: { select: { code: true, title: true } },
            sections: {
              select: { id: true, name: true },
              orderBy: { name: "asc" },
            },
          },
        },
      },
    });
    rawOfferings = assignments.map((a) => a.offering);
  }

  if (rawOfferings.length === 0) {
    return { offerings: [], schedules: [] };
  }

  const offeringIds = rawOfferings.map((o) => o.id);
  const rawSchedules = await prisma.classSchedule.findMany({
    where: { offeringId: { in: offeringIds } },
    include: {
      offering: {
        include: { course: { select: { code: true, title: true } } },
      },
      section: { select: { name: true } },
    },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });

  return {
    offerings: rawOfferings.map((o) => ({
      offeringId: o.id,
      courseCode: o.course.code,
      courseTitle: o.course.title,
      term: o.term,
      academicYear: o.academicYear,
      sections: o.sections,
    })),
    schedules: rawSchedules.map((s) => ({
      id: s.id,
      offeringId: s.offeringId,
      courseCode: s.offering.course.code,
      courseTitle: s.offering.course.title,
      sectionId: s.sectionId,
      sectionName: s.section?.name ?? null,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      room: s.room,
      effectiveFrom: s.effectiveFrom.toISOString().slice(0, 10),
      effectiveTo: s.effectiveTo.toISOString().slice(0, 10),
    })),
  };
}

/**
 * Generates an RFC 5545 compliant iCalendar string (.ics) of upcoming deadlines.
 */
export function generateICalendarFeed(
  events: CalendarEvent[],
  calendarName = "RUET ELMS Deadlines"
): string {
  function formatICalDate(isoString: string): string {
    const date = new Date(isoString);
    return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }

  function escapeICalText(str?: string | null): string {
    if (!str) return "";
    return str
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\n/g, "\\n");
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RUET ELMS//Academic Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeICalText(calendarName)}`,
    "X-WR-TIMEZONE:Asia/Dhaka",
  ];

  for (const event of events) {
    const dtStart = formatICalDate(event.startDate);
    const dtEnd = event.endDate ? formatICalDate(event.endDate) : dtStart;
    const now = formatICalDate(new Date().toISOString());
    const summary = event.courseCode
      ? `[${event.courseCode}] ${event.title}`
      : event.title;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${event.id}@ruet.ac.bd`);
    lines.push(`DTSTAMP:${now}`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`SUMMARY:${escapeICalText(summary)}`);
    if (event.description) {
      lines.push(`DESCRIPTION:${escapeICalText(event.description)}`);
    }
    if (event.location) {
      lines.push(`LOCATION:${escapeICalText(event.location)}`);
    }
    lines.push(`CATEGORIES:${event.type}`);
    lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
