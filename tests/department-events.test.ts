import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createDepartmentEventSchema } from "@/lib/validations/calendar-events";
import {
  getCalendarData,
  generateICalendarFeed,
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
  createDepartmentEventAction,
  deleteDepartmentEventAction,
} from "@/actions/calendar-events";

describe("T9a: Department Events on Academic Calendar & .ics Export", () => {
  const createdEventIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdDeptIds: string[] = [];

  let cseDept: { id: string; code: string; name: string };
  let eeeDept: { id: string; code: string; name: string };

  let cseAdminUser: { id: string; email: string; name: string; role: Role };
  let cseStudentUser: { id: string; email: string; name: string; role: Role };
  let eeeStudentUser: { id: string; email: string; name: string; role: Role };
  let superAdminUser: { id: string; email: string; name: string; role: Role };

  beforeAll(async () => {
    const suffix = Date.now().toString();

    const existingCse = await prisma.department.findUnique({
      where: { code: "CSE" },
      select: { id: true, code: true, name: true },
    });
    if (existingCse) {
      cseDept = existingCse;
    } else {
      cseDept = await prisma.department.create({
        data: {
          code: `TCSE${suffix.slice(-4)}`,
          name: "Test Computer Science & Engineering",
          isActive: true,
        },
        select: { id: true, code: true, name: true },
      });
      createdDeptIds.push(cseDept.id);
    }

    const existingEee = await prisma.department.findUnique({
      where: { code: "EEE" },
      select: { id: true, code: true, name: true },
    });
    if (existingEee) {
      eeeDept = existingEee;
    } else {
      eeeDept = await prisma.department.create({
        data: {
          code: `TEEE${suffix.slice(-4)}`,
          name: "Test Electrical & Electronic Engineering",
          isActive: true,
        },
        select: { id: true, code: true, name: true },
      });
      createdDeptIds.push(eeeDept.id);
    }

    const cseAdmin = await prisma.user.create({
      data: {
        email: `t9a-cse-admin-${suffix}@ruet.ac.bd`,
        name: "T9a CSE Dept Admin",
        passwordHash: "hash",
        role: Role.DEPT_ADMIN,
        teacherProfile: {
          create: {
            employeeId: `EMP-T9A-${suffix}`,
            departmentId: cseDept.id,
            designation: "Head",
          },
        },
      },
    });
    createdUserIds.push(cseAdmin.id);
    cseAdminUser = {
      id: cseAdmin.id,
      email: cseAdmin.email,
      name: cseAdmin.name,
      role: cseAdmin.role,
    };

    const cseStudent = await prisma.user.create({
      data: {
        email: `t9a-cse-stu-${suffix}@student.ruet.ac.bd`,
        name: "T9a CSE Student",
        passwordHash: "hash",
        role: Role.STUDENT,
        studentProfile: {
          create: {
            studentId: `T9ACSE${suffix.slice(-6)}`,
            departmentId: cseDept.id,
            batch: "2022",
            level: 3,
            term: 1,
          },
        },
      },
    });
    createdUserIds.push(cseStudent.id);
    cseStudentUser = {
      id: cseStudent.id,
      email: cseStudent.email,
      name: cseStudent.name,
      role: cseStudent.role,
    };

    const eeeStudent = await prisma.user.create({
      data: {
        email: `t9a-eee-stu-${suffix}@student.ruet.ac.bd`,
        name: "T9a EEE Student",
        passwordHash: "hash",
        role: Role.STUDENT,
        studentProfile: {
          create: {
            studentId: `T9AEEE${suffix.slice(-6)}`,
            departmentId: eeeDept.id,
            batch: "2022",
            level: 3,
            term: 1,
          },
        },
      },
    });
    createdUserIds.push(eeeStudent.id);
    eeeStudentUser = {
      id: eeeStudent.id,
      email: eeeStudent.email,
      name: eeeStudent.name,
      role: eeeStudent.role,
    };

    const superAdmin = await prisma.user.create({
      data: {
        email: `t9a-super-admin-${suffix}@ruet.ac.bd`,
        name: "T9a Super Admin",
        passwordHash: "hash",
        role: Role.SUPER_ADMIN,
      },
    });
    createdUserIds.push(superAdmin.id);
    superAdminUser = {
      id: superAdmin.id,
      email: superAdmin.email,
      name: superAdmin.name,
      role: superAdmin.role,
    };
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: {
        userId: { in: createdUserIds },
        objectType: "DepartmentEvent",
      },
    });
    await prisma.departmentEvent.deleteMany({
      where: {
        OR: [
          { id: { in: createdEventIds } },
          { createdById: { in: createdUserIds } },
        ],
      },
    });
    await prisma.studentProfile.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await prisma.teacherProfile.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
    if (createdDeptIds.length > 0) {
      await prisma.department.deleteMany({
        where: { id: { in: createdDeptIds } },
      });
    }
  });

  describe("Validation (createDepartmentEventSchema)", () => {
    it("rejects events where endAt is before startAt", () => {
      const result = createDepartmentEventSchema.safeParse({
        departmentId: "dept-1",
        title: "Invalid Range Event",
        startAt: "2026-10-15T12:00:00Z",
        endAt: "2026-10-15T10:00:00Z",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toContain("endAt");
      }
    });

    it("accepts startAt <= endAt and normalizes empty optional strings to null", () => {
      const equalResult = createDepartmentEventSchema.safeParse({
        departmentId: "dept-1",
        title: "CSE Orientation",
        description: "   ",
        location: "",
        startAt: "2026-10-15T04:00:00Z",
        endAt: "2026-10-15T04:00:00Z",
      });

      expect(equalResult.success).toBe(true);
      if (equalResult.success) {
        expect(equalResult.data.description).toBeNull();
        expect(equalResult.data.location).toBeNull();
      }

      const rangeResult = createDepartmentEventSchema.safeParse({
        departmentId: "dept-1",
        title: "CSE Tech Seminar",
        description: "Annual Research Showcase",
        location: "Central Auditorium",
        startAt: "2026-10-15T04:00:00Z",
        endAt: "2026-10-15T07:00:00Z",
      });

      expect(rangeResult.success).toBe(true);
      if (rangeResult.success) {
        expect(rangeResult.data.location).toBe("Central Auditorium");
        expect(rangeResult.data.description).toBe("Annual Research Showcase");
      }
    });
  });

  describe("RBAC Server Actions & Department Scoping", () => {
    it("allows CSE DEPT_ADMIN to create a CSE event, blocks EEE event creation, and scopes calendar visibility by department", async () => {
      // 1. CSE DEPT_ADMIN creates CSE event
      mockGetServerSession.mockResolvedValue({
        user: { ...cseAdminUser, mustChangePassword: false },
      });

      const createCseRes = await createDepartmentEventAction({
        departmentId: cseDept.id,
        title: "CSE Thesis Defense Showcase",
        description: "Mandatory attendance for final-year CSE students.",
        location: "CSE Seminar Room 301",
        startAt: "2026-11-10T04:00:00Z",
        endAt: "2026-11-10T06:00:00Z",
      });

      expect(createCseRes.success).toBe(true);
      if (!createCseRes.success || !createCseRes.data) {
        throw new Error("Expected CSE department event creation to succeed");
      }
      const cseEventId = createCseRes.data.id;
      createdEventIds.push(cseEventId);

      // Verify AuditLog entry was recorded
      const createdLog = await prisma.auditLog.findFirst({
        where: {
          action: "DEPARTMENT_EVENT_CREATED",
          objectType: "DepartmentEvent",
          objectId: cseEventId,
        },
      });
      expect(createdLog).not.toBeNull();
      expect(createdLog?.userId).toBe(cseAdminUser.id);

      // 2. CSE DEPT_ADMIN cannot create an event in EEE
      const crossDeptCreateRes = await createDepartmentEventAction({
        departmentId: eeeDept.id,
        title: "Unauthorized EEE Event",
        startAt: "2026-11-11T04:00:00Z",
        endAt: "2026-11-11T05:00:00Z",
      });
      expect(crossDeptCreateRes.success).toBe(false);

      // 3. Student role cannot create a department event
      mockGetServerSession.mockResolvedValue({
        user: { ...cseStudentUser, mustChangePassword: false },
      });
      const studentCreateRes = await createDepartmentEventAction({
        departmentId: cseDept.id,
        title: "Student Attempt",
        startAt: "2026-11-11T04:00:00Z",
        endAt: "2026-11-11T05:00:00Z",
      });
      expect(studentCreateRes.success).toBe(false);

      // 4. SUPER_ADMIN creates an EEE event
      mockGetServerSession.mockResolvedValue({
        user: { ...superAdminUser, mustChangePassword: false },
      });
      const createEeeRes = await createDepartmentEventAction({
        departmentId: eeeDept.id,
        title: "EEE Robotics Symposium",
        description: "Guest lecture on embedded robotics.",
        location: "EEE Auditorium",
        startAt: "2026-11-12T05:00:00Z",
        endAt: "2026-11-12T07:00:00Z",
      });
      expect(createEeeRes.success).toBe(true);
      if (!createEeeRes.success || !createEeeRes.data) {
        throw new Error("Expected EEE department event creation to succeed");
      }
      const eeeEventId = createEeeRes.data.id;
      createdEventIds.push(eeeEventId);

      // 5. Department scoping in getCalendarData
      const eeeCalendar = await getCalendarData(
        eeeStudentUser.id,
        eeeStudentUser.role
      );
      const eeeEventIds = eeeCalendar.events.map((e) => e.id);
      expect(eeeEventIds).toContain(`dept-event-${eeeEventId}`);
      expect(eeeEventIds).not.toContain(`dept-event-${cseEventId}`);

      const cseCalendar = await getCalendarData(
        cseStudentUser.id,
        cseStudentUser.role
      );
      const cseEventIds = cseCalendar.events.map((e) => e.id);
      expect(cseEventIds).toContain(`dept-event-${cseEventId}`);
      expect(cseEventIds).not.toContain(`dept-event-${eeeEventId}`);

      const superCalendar = await getCalendarData(
        superAdminUser.id,
        superAdminUser.role
      );
      const superEventIds = superCalendar.events.map((e) => e.id);
      expect(superEventIds).toContain(`dept-event-${cseEventId}`);
      expect(superEventIds).toContain(`dept-event-${eeeEventId}`);

      // 6. .ics export includes DEPARTMENT_EVENT category and LOCATION
      const ics = generateICalendarFeed(cseCalendar.events, "CSE Student Feed");
      expect(ics).toContain(`UID:dept-event-${cseEventId}@ruet.ac.bd`);
      expect(ics).toContain(
        `SUMMARY:[${cseDept.code}] CSE Thesis Defense Showcase`
      );
      expect(ics).toContain("LOCATION:CSE Seminar Room 301");
      expect(ics).toContain("CATEGORIES:DEPARTMENT_EVENT");

      // 7. CSE DEPT_ADMIN cannot delete EEE event
      mockGetServerSession.mockResolvedValue({
        user: { ...cseAdminUser, mustChangePassword: false },
      });
      const crossDeptDeleteRes = await deleteDepartmentEventAction(eeeEventId);
      expect(crossDeptDeleteRes.success).toBe(false);

      const eeeStillExists = await prisma.departmentEvent.findUnique({
        where: { id: eeeEventId },
      });
      expect(eeeStillExists).not.toBeNull();

      // 8. CSE DEPT_ADMIN can delete their own CSE event and AuditLog records deletion
      const deleteCseRes = await deleteDepartmentEventAction(cseEventId);
      expect(deleteCseRes.success).toBe(true);

      const cseDeletedCheck = await prisma.departmentEvent.findUnique({
        where: { id: cseEventId },
      });
      expect(cseDeletedCheck).toBeNull();

      const deletedLog = await prisma.auditLog.findFirst({
        where: {
          action: "DEPARTMENT_EVENT_DELETED",
          objectType: "DepartmentEvent",
          objectId: cseEventId,
        },
      });
      expect(deletedLog).not.toBeNull();
    });
  });
});
