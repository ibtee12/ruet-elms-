import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { OfferingTeacherRole, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { classScheduleSchema } from "@/lib/validations/calendar-events";
import {
  expandClassScheduleOccurrences,
  generateICalendarFeed,
  getCalendarData,
  getDhakaDateKey,
} from "@/services/calendar";

const { mockGetServerSession, mockRevalidatePath } = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockRevalidatePath: vi.fn(),
}));

vi.mock("next-auth/next", () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

import {
  createClassScheduleAction,
  deleteClassScheduleAction,
} from "@/actions/calendar-events";

describe("T9b: Recurring Class Schedules on Academic Calendar & .ics Export", () => {
  const createdScheduleIds: string[] = [];
  const createdUserIds: string[] = [];
  let createdCourseId: string | null = null;
  let createdOfferingId: string | null = null;
  let createdArchivedOfferingId: string | null = null;
  let sectionAId: string;
  let sectionBId: string;

  let instructorUser: { id: string; email: string; name: string; role: Role };
  let taUser: { id: string; email: string; name: string; role: Role };
  let studentAUser: { id: string; email: string; name: string; role: Role };
  let testCourseCode: string;

  beforeAll(async () => {
    const suffix = Date.now().toString();
    const dept = await prisma.department.findFirst({
      where: { isActive: true },
      select: { id: true, code: true },
    });
    if (!dept) {
      throw new Error("Expected at least one active department in seeded DB.");
    }

    const instructor = await prisma.user.create({
      data: {
        email: `t9b-inst-${suffix}@ruet.ac.bd`,
        name: "T9b Instructor",
        passwordHash: "hash",
        role: Role.TEACHER,
        teacherProfile: {
          create: {
            employeeId: `EMP-T9B-I-${suffix}`,
            departmentId: dept.id,
            designation: "Associate Professor",
          },
        },
      },
    });
    createdUserIds.push(instructor.id);
    instructorUser = {
      id: instructor.id,
      email: instructor.email,
      name: instructor.name,
      role: instructor.role,
    };

    const ta = await prisma.user.create({
      data: {
        email: `t9b-ta-${suffix}@ruet.ac.bd`,
        name: "T9b Teaching Assistant",
        passwordHash: "hash",
        role: Role.TEACHER,
        teacherProfile: {
          create: {
            employeeId: `EMP-T9B-T-${suffix}`,
            departmentId: dept.id,
            designation: "Teaching Assistant",
          },
        },
      },
    });
    createdUserIds.push(ta.id);
    taUser = {
      id: ta.id,
      email: ta.email,
      name: ta.name,
      role: ta.role,
    };

    const studentA = await prisma.user.create({
      data: {
        email: `t9b-stu-a-${suffix}@student.ruet.ac.bd`,
        name: "T9b Student A",
        passwordHash: "hash",
        role: Role.STUDENT,
        studentProfile: {
          create: {
            studentId: `T9BSTU${suffix.slice(-6)}`,
            departmentId: dept.id,
            batch: "2022",
            level: 3,
            term: 1,
          },
        },
      },
    });
    createdUserIds.push(studentA.id);
    studentAUser = {
      id: studentA.id,
      email: studentA.email,
      name: studentA.name,
      role: studentA.role,
    };

    testCourseCode = `T9B-${suffix.slice(-4)}`;
    const course = await prisma.course.create({
      data: {
        code: testCourseCode,
        title: "Software Engineering Timetable Test",
        credits: 3,
        departmentId: dept.id,
      },
    });
    createdCourseId = course.id;

    const offering = await prisma.courseOffering.create({
      data: {
        courseId: course.id,
        term: "Odd",
        academicYear: "2026",
        status: "PUBLISHED",
        sections: {
          create: [{ name: "A" }, { name: "B" }],
        },
        offeringTeachers: {
          create: [
            { userId: instructor.id, role: OfferingTeacherRole.INSTRUCTOR },
            { userId: ta.id, role: OfferingTeacherRole.TA },
          ],
        },
      },
      include: { sections: true },
    });
    createdOfferingId = offering.id;
    sectionAId = offering.sections.find((s) => s.name === "A")!.id;
    sectionBId = offering.sections.find((s) => s.name === "B")!.id;

    await prisma.enrollment.create({
      data: {
        studentId: studentA.id,
        sectionId: sectionAId,
        status: "ACTIVE",
      },
    });

    const archivedOffering = await prisma.courseOffering.create({
      data: {
        courseId: course.id,
        term: "Even",
        academicYear: "2025",
        status: "ARCHIVED",
        offeringTeachers: {
          create: [
            { userId: instructor.id, role: OfferingTeacherRole.INSTRUCTOR },
          ],
        },
      },
    });
    createdArchivedOfferingId = archivedOffering.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: {
        userId: { in: createdUserIds },
        objectType: "ClassSchedule",
      },
    });
    await prisma.classSchedule.deleteMany({
      where: {
        OR: [
          { id: { in: createdScheduleIds } },
          {
            offeringId: {
              in: [createdOfferingId, createdArchivedOfferingId].filter(
                (id): id is string => Boolean(id)
              ),
            },
          },
        ],
      },
    });

    const offeringIdsToDelete = [
      createdOfferingId,
      createdArchivedOfferingId,
    ].filter((id): id is string => Boolean(id));

    if (offeringIdsToDelete.length > 0) {
      await prisma.enrollment.deleteMany({
        where: { section: { offeringId: { in: offeringIdsToDelete } } },
      });
      await prisma.offeringTeacher.deleteMany({
        where: { offeringId: { in: offeringIdsToDelete } },
      });
      await prisma.section.deleteMany({
        where: { offeringId: { in: offeringIdsToDelete } },
      });
      await prisma.courseOffering.deleteMany({
        where: { id: { in: offeringIdsToDelete } },
      });
    }

    if (createdCourseId) {
      await prisma.course.delete({ where: { id: createdCourseId } });
    }

    await prisma.studentProfile.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await prisma.teacherProfile.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  });

  describe("expandClassScheduleOccurrences (Pure Helper)", () => {
    it("matches exact Asia/Dhaka weekdays and converts +06:00 wall-clock times cleanly to UTC", () => {
      // Every Sunday (0) in October 2026: Oct 4, Oct 11, Oct 18, Oct 25
      const occurrences = expandClassScheduleOccurrences(
        {
          id: "sched-sun",
          dayOfWeek: 0,
          startTime: "09:30",
          endTime: "10:50",
          effectiveFrom: new Date("2026-10-01T00:00:00Z"),
          effectiveTo: new Date("2026-10-31T00:00:00Z"),
        },
        "2026-10-01",
        "2026-10-31"
      );

      expect(occurrences.map((o) => o.dhakaDateKey)).toEqual([
        "2026-10-04",
        "2026-10-11",
        "2026-10-18",
        "2026-10-25",
      ]);
      // 09:30 Asia/Dhaka (+06:00) == 03:30 UTC
      expect(occurrences[0].startAt.toISOString()).toBe(
        "2026-10-04T03:30:00.000Z"
      );
      expect(occurrences[0].endAt.toISOString()).toBe(
        "2026-10-04T04:50:00.000Z"
      );
    });

    it("preserves Dhaka date key when Dhaka wall-clock time precedes 06:00 AM (crosses UTC midnight)", () => {
      // 00:30 AM Dhaka on Sunday 2026-10-18 == 18:30 UTC on Saturday 2026-10-17
      const occurrences = expandClassScheduleOccurrences(
        {
          id: "sched-midnight",
          dayOfWeek: 0,
          startTime: "00:30",
          endTime: "01:30",
          effectiveFrom: "2026-10-18",
          effectiveTo: "2026-10-18",
        },
        "2026-10-15",
        "2026-10-20"
      );

      expect(occurrences).toHaveLength(1);
      expect(occurrences[0].dhakaDateKey).toBe("2026-10-18");
      expect(getDhakaDateKey(occurrences[0].startAt)).toBe("2026-10-18");
      expect(occurrences[0].startAt.toISOString()).toBe(
        "2026-10-17T18:30:00.000Z"
      );
      expect(occurrences[0].endAt.toISOString()).toBe(
        "2026-10-17T19:30:00.000Z"
      );
    });

    it("clamps occurrences to intersection of [windowStart, windowEnd] and [effectiveFrom, effectiveTo]", () => {
      const clamped = expandClassScheduleOccurrences(
        {
          id: "sched-clamp",
          dayOfWeek: 0, // Sunday
          startTime: "10:00",
          endTime: "11:00",
          effectiveFrom: "2026-10-01",
          effectiveTo: "2026-10-31",
        },
        "2026-10-10",
        "2026-10-20"
      );
      expect(clamped.map((o) => o.dhakaDateKey)).toEqual([
        "2026-10-11",
        "2026-10-18",
      ]);

      const disjoint = expandClassScheduleOccurrences(
        {
          id: "sched-disjoint",
          dayOfWeek: 0,
          startTime: "10:00",
          endTime: "11:00",
          effectiveFrom: "2026-10-01",
          effectiveTo: "2026-10-10",
        },
        "2026-10-11",
        "2026-10-31"
      );
      expect(disjoint).toEqual([]);
    });
  });

  describe("Validation (classScheduleSchema)", () => {
    it("rejects out-of-range weekday, malformed HH:mm, inverted times, and inverted effective dates", () => {
      expect(
        classScheduleSchema.safeParse({
          offeringId: "off-1",
          dayOfWeek: 7,
          startTime: "09:00",
          endTime: "10:00",
          effectiveFrom: "2026-10-01",
          effectiveTo: "2026-12-01",
        }).success
      ).toBe(false);

      expect(
        classScheduleSchema.safeParse({
          offeringId: "off-1",
          dayOfWeek: 1,
          startTime: "9:00",
          endTime: "10:00",
          effectiveFrom: "2026-10-01",
          effectiveTo: "2026-12-01",
        }).success
      ).toBe(false);

      const badTime = classScheduleSchema.safeParse({
        offeringId: "off-1",
        dayOfWeek: 1,
        startTime: "11:00",
        endTime: "10:00",
        effectiveFrom: "2026-10-01",
        effectiveTo: "2026-12-01",
      });
      expect(badTime.success).toBe(false);
      if (!badTime.success) {
        expect(badTime.error.issues[0]?.path).toContain("endTime");
      }

      const badDates = classScheduleSchema.safeParse({
        offeringId: "off-1",
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "10:00",
        effectiveFrom: "2026-12-01",
        effectiveTo: "2026-10-01",
      });
      expect(badDates.success).toBe(false);
      if (!badDates.success) {
        expect(badDates.error.issues[0]?.path).toContain("effectiveTo");
      }
    });

    it("accepts valid schedule inputs and normalizes empty optional strings to null", () => {
      const parsed = classScheduleSchema.safeParse({
        offeringId: "off-1",
        sectionId: "",
        dayOfWeek: 2,
        startTime: "14:00",
        endTime: "15:30",
        room: "   ",
        effectiveFrom: "2026-10-01",
        effectiveTo: "2026-10-01",
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.sectionId).toBeNull();
        expect(parsed.data.room).toBeNull();
      }
    });
  });

  describe("RBAC, Section Scoping & .ics Inclusion", () => {
    it("enforces Instructor/writable guards, scopes student timetable by section, and exports CLASS_SESSION to .ics", async () => {
      if (!createdOfferingId || !createdArchivedOfferingId) {
        throw new Error("Missing test offerings.");
      }

      const todayMs = Date.now();
      const effectiveFrom = getDhakaDateKey(todayMs - 7 * 24 * 60 * 60 * 1000);
      const effectiveTo = getDhakaDateKey(todayMs + 28 * 24 * 60 * 60 * 1000);
      // Pick today's Dhaka weekday so at least 1 occurrence is guaranteed inside [today-7d, today+28d]
      const targetDhakaKey = getDhakaDateKey(todayMs + 24 * 60 * 60 * 1000);
      const [ty, tm, td] = targetDhakaKey.split("-").map(Number);
      const targetDayOfWeek = new Date(Date.UTC(ty, tm - 1, td)).getUTCDay();

      // 1. TA cannot create a class schedule
      mockGetServerSession.mockResolvedValue({
        user: { ...taUser, mustChangePassword: false },
      });
      const taRes = await createClassScheduleAction({
        offeringId: createdOfferingId,
        sectionId: sectionAId,
        dayOfWeek: targetDayOfWeek,
        startTime: "08:00",
        endTime: "09:00",
        room: "Room 101",
        effectiveFrom,
        effectiveTo,
      });
      expect(taRes.success).toBe(false);

      // 2. Instructor cannot add schedule to ARCHIVED offering
      mockGetServerSession.mockResolvedValue({
        user: { ...instructorUser, mustChangePassword: false },
      });
      const archivedRes = await createClassScheduleAction({
        offeringId: createdArchivedOfferingId,
        dayOfWeek: targetDayOfWeek,
        startTime: "08:00",
        endTime: "09:00",
        effectiveFrom,
        effectiveTo,
      });
      expect(archivedRes.success).toBe(false);

      // 3. Instructor creates Section A slot, Section B slot, and Offering-wide (sectionId: null) slot
      const slotARes = await createClassScheduleAction({
        offeringId: createdOfferingId,
        sectionId: sectionAId,
        dayOfWeek: targetDayOfWeek,
        startTime: "09:00",
        endTime: "10:00",
        room: "CSE 201",
        effectiveFrom,
        effectiveTo,
      });
      expect(slotARes.success).toBe(true);
      if (!slotARes.success || !slotARes.data) {
        throw new Error("Expected Section A schedule creation to succeed.");
      }
      const slotAId = slotARes.data.id;
      createdScheduleIds.push(slotAId);

      const slotBRes = await createClassScheduleAction({
        offeringId: createdOfferingId,
        sectionId: sectionBId,
        dayOfWeek: targetDayOfWeek,
        startTime: "11:00",
        endTime: "12:00",
        room: "CSE 202",
        effectiveFrom,
        effectiveTo,
      });
      expect(slotBRes.success).toBe(true);
      if (!slotBRes.success || !slotBRes.data) {
        throw new Error("Expected Section B schedule creation to succeed.");
      }
      const slotBId = slotBRes.data.id;
      createdScheduleIds.push(slotBId);

      const slotAllRes = await createClassScheduleAction({
        offeringId: createdOfferingId,
        sectionId: null,
        dayOfWeek: targetDayOfWeek,
        startTime: "14:00",
        endTime: "15:00",
        room: "Gallery 1",
        effectiveFrom,
        effectiveTo,
      });
      expect(slotAllRes.success).toBe(true);
      if (!slotAllRes.success || !slotAllRes.data) {
        throw new Error("Expected offering-wide schedule creation to succeed.");
      }
      const slotAllId = slotAllRes.data.id;
      createdScheduleIds.push(slotAllId);

      const createAudit = await prisma.auditLog.findFirst({
        where: {
          action: "CLASS_SCHEDULE_CREATED",
          objectType: "ClassSchedule",
          objectId: slotAId,
        },
      });
      expect(createAudit).not.toBeNull();

      // 4. Student A sees Section A & All-Sections occurrences, NOT Section B occurrences
      const studentCalendar = await getCalendarData(
        studentAUser.id,
        studentAUser.role
      );
      const studentClassEvents = studentCalendar.events.filter(
        (e) => e.type === "CLASS_SESSION" && e.offeringId === createdOfferingId
      );
      expect(
        studentClassEvents.some((e) => e.id.startsWith(`class-${slotAId}-`))
      ).toBe(true);
      expect(
        studentClassEvents.some((e) => e.id.startsWith(`class-${slotAllId}-`))
      ).toBe(true);
      expect(
        studentClassEvents.some((e) => e.id.startsWith(`class-${slotBId}-`))
      ).toBe(false);

      // 5. Instructor sees all 3 slots
      const instructorCalendar = await getCalendarData(
        instructorUser.id,
        instructorUser.role
      );
      const instructorClassEvents = instructorCalendar.events.filter(
        (e) => e.type === "CLASS_SESSION" && e.offeringId === createdOfferingId
      );
      expect(
        instructorClassEvents.some((e) => e.id.startsWith(`class-${slotAId}-`))
      ).toBe(true);
      expect(
        instructorClassEvents.some((e) => e.id.startsWith(`class-${slotBId}-`))
      ).toBe(true);
      expect(
        instructorClassEvents.some((e) =>
          e.id.startsWith(`class-${slotAllId}-`)
        )
      ).toBe(true);

      // 6. .ics export includes CLASS_SESSION and LOCATION
      const ics = generateICalendarFeed(
        studentCalendar.events,
        "Student Timetable"
      );
      expect(ics).toContain(`UID:class-${slotAId}-${targetDhakaKey}@ruet.ac.bd`);
      expect(ics).toContain(
        `SUMMARY:[${testCourseCode}] Software Engineering Timetable Test (Section A)`
      );
      expect(ics).toContain("LOCATION:CSE 201");
      expect(ics).toContain("CATEGORIES:CLASS_SESSION");

      // 7. Instructor deletes slotA -> deleted + AuditLog recorded
      const delRes = await deleteClassScheduleAction(slotAId);
      expect(delRes.success).toBe(true);

      const deletedSlot = await prisma.classSchedule.findUnique({
        where: { id: slotAId },
      });
      expect(deletedSlot).toBeNull();

      const deleteAudit = await prisma.auditLog.findFirst({
        where: {
          action: "CLASS_SCHEDULE_DELETED",
          objectType: "ClassSchedule",
          objectId: slotAId,
        },
      });
      expect(deleteAudit).not.toBeNull();
    });
  });
});
