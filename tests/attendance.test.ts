import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  AttendanceStatus,
  CourseOfferingStatus,
  Role,
} from "@prisma/client";
import { ForbiddenError } from "@/lib/auth/errors";

const {
  mockRequireRole,
  mockGetServerSession,
  mockAssertOfferingTeacher,
  mockAssertOfferingWritable,
  mockAssertEnrolled,
  mockRevalidatePath,
  mockHeaders,
  mockSectionFindUnique,
  mockSessionFindUnique,
  mockSessionFindMany,
  mockSessionCreate,
  mockSessionDelete,
  mockRecordUpsert,
  mockEnrollmentFindMany,
  mockCourseOfferingFindUnique,
  mockCourseOfferingFindUniqueOrThrow,
  mockAuditLogCreate,
  mockTransaction,
} = vi.hoisted(() => {
  const sessionCreate = vi.fn();
  const sessionDelete = vi.fn();
  const recordUpsert = vi.fn();
  const auditLogCreate = vi.fn();
  const tx = {
    attendanceSession: {
      create: sessionCreate,
      delete: sessionDelete,
    },
    attendanceRecord: {
      upsert: recordUpsert,
    },
    auditLog: {
      create: auditLogCreate,
    },
  };
  return {
    mockRequireRole: vi.fn(),
    mockGetServerSession: vi.fn(),
    mockAssertOfferingTeacher: vi.fn(),
    mockAssertOfferingWritable: vi.fn(),
    mockAssertEnrolled: vi.fn(),
    mockRevalidatePath: vi.fn(),
    mockHeaders: vi.fn(),
    mockSectionFindUnique: vi.fn(),
    mockSessionFindUnique: vi.fn(),
    mockSessionFindMany: vi.fn(),
    mockSessionCreate: sessionCreate,
    mockSessionDelete: sessionDelete,
    mockRecordUpsert: recordUpsert,
    mockEnrollmentFindMany: vi.fn(),
    mockCourseOfferingFindUnique: vi.fn(),
    mockCourseOfferingFindUniqueOrThrow: vi.fn(),
    mockAuditLogCreate: auditLogCreate,
    mockTransaction: vi.fn(async (cb: (txArg: typeof tx) => Promise<unknown>) =>
      cb(tx)
    ),
  };
});

vi.mock("@/lib/auth/session", () => ({
  requireRole: mockRequireRole,
}));

vi.mock("next-auth/next", () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock("@/lib/auth", () => ({
  authOptions: {},
}));

vi.mock("@/lib/auth/guards", () => ({
  assertOfferingTeacher: mockAssertOfferingTeacher,
  assertOfferingWritable: mockAssertOfferingWritable,
  assertEnrolled: mockAssertEnrolled,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    section: { findUnique: mockSectionFindUnique },
    attendanceSession: {
      findUnique: mockSessionFindUnique,
      findMany: mockSessionFindMany,
      create: mockSessionCreate,
      delete: mockSessionDelete,
    },
    attendanceRecord: { upsert: mockRecordUpsert },
    enrollment: { findMany: mockEnrollmentFindMany },
    courseOffering: {
      findUnique: mockCourseOfferingFindUnique,
      findUniqueOrThrow: mockCourseOfferingFindUniqueOrThrow,
    },
    auditLog: { create: mockAuditLogCreate },
    $transaction: mockTransaction,
  },
}));

import {
  calculateAttendanceStats,
  generateAttendanceCsv,
  getStudentAttendanceData,
  TeacherAttendanceData,
} from "@/services/attendance";
import {
  createAttendanceSessionAction,
  saveAttendanceRecordsAction,
} from "@/actions/attendance";
import { GET as exportAttendanceCsvRoute } from "@/app/api/teach/[offeringId]/attendance/export/route";

describe("T4a: Core Attendance Tracking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(new Headers({ "x-forwarded-for": "127.0.0.1" }));
  });

  describe("calculateAttendanceStats", () => {
    it("returns 100% and not low-attendance when 0 sessions recorded", () => {
      expect(
        calculateAttendanceStats({
          present: 0,
          late: 0,
          excused: 0,
          absent: 0,
        })
      ).toEqual({
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
        total: 0,
        attended: 0,
        percentage: 100,
        isLowAttendance: false,
      });
    });

    it("does not flag exact 75% threshold as low attendance", () => {
      const stats = calculateAttendanceStats({
        present: 2,
        late: 1,
        excused: 0,
        absent: 1,
      });
      expect(stats.percentage).toBe(75);
      expect(stats.isLowAttendance).toBe(false);
    });

    it("flags <75% and rounds to 1 decimal place", () => {
      const stats = calculateAttendanceStats({
        present: 1,
        late: 1,
        excused: 0,
        absent: 1,
      });
      expect(stats.percentage).toBe(66.7);
      expect(stats.isLowAttendance).toBe(true);
    });
  });

  describe("generateAttendanceCsv", () => {
    it("neutralizes CSV formula injection payloads across student fields", () => {
      const data: TeacherAttendanceData = {
        offeringId: "off_1",
        courseCode: "CSE 3205",
        courseTitle: "Software Engineering",
        term: "Even",
        academicYear: "2026",
        status: CourseOfferingStatus.PUBLISHED,
        isArchived: false,
        sections: [{ id: "sec_a", name: "A" }],
        selectedSectionId: "sec_a",
        selectedSectionName: "A",
        sessions: [
          {
            id: "sess_1",
            sectionId: "sec_a",
            date: "2026-10-12",
            sessionNo: 1,
            topic: "Intro",
            recordedByName: "Dr. Rahman",
            recordsByStudent: {
              stu_1: { status: AttendanceStatus.PRESENT, note: null },
            },
          },
        ],
        students: [
          {
            studentId: "stu_1",
            rollNo: "=2203001",
            name: "+cmd|' /C calc'!A0",
            email: "@evil@student.ruet.ac.bd",
            stats: calculateAttendanceStats({
              present: 1,
              late: 0,
              excused: 0,
              absent: 0,
            }),
          },
        ],
        summary: {
          totalSessions: 1,
          averagePercentage: 100,
          lowAttendanceCount: 0,
        },
      };

      const csv = generateAttendanceCsv(data);
      const rows = csv.split("\n");
      expect(rows).toHaveLength(2);
      expect(rows[1]).toContain(`"'=2203001"`);
      expect(rows[1]).toContain(`"'+cmd|' /C calc'!A0"`);
      expect(rows[1]).toContain(`"'@evil@student.ruet.ac.bd"`);
      expect(rows[1]).toContain(`"PRESENT"`);
    });
  });

  describe("RBAC & ARCHIVED Lock", () => {
    it("rejects STUDENT role on createAttendanceSessionAction and saveAttendanceRecordsAction", async () => {
      mockRequireRole.mockRejectedValue(new ForbiddenError("Access denied."));

      await expect(
        createAttendanceSessionAction({
          offeringId: "off_1",
          sectionId: "sec_a",
          date: "2026-10-12",
          sessionNo: 1,
        })
      ).rejects.toThrow(ForbiddenError);

      await expect(
        saveAttendanceRecordsAction({
          offeringId: "off_1",
          sessionId: "sess_1",
          records: [{ studentId: "stu_1", status: "PRESENT" }],
        })
      ).rejects.toThrow(ForbiddenError);
    });

    it("rejects writes on ARCHIVED course offerings", async () => {
      mockRequireRole.mockResolvedValue({
        id: "teacher_1",
        role: Role.TEACHER,
      });
      mockAssertOfferingTeacher.mockResolvedValue({ role: "INSTRUCTOR" });
      mockAssertOfferingWritable.mockRejectedValue(
        new ForbiddenError("Course offering is ARCHIVED and read-only.")
      );

      await expect(
        createAttendanceSessionAction({
          offeringId: "off_archived",
          sectionId: "sec_a",
          date: "2026-10-12",
          sessionNo: 1,
        })
      ).rejects.toThrow(ForbiddenError);

      expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("creates session and saves bulk attendance records inside $transaction", async () => {
      mockRequireRole.mockResolvedValue({
        id: "teacher_1",
        role: Role.TEACHER,
      });
      mockAssertOfferingTeacher.mockResolvedValue({ role: "INSTRUCTOR" });
      mockAssertOfferingWritable.mockResolvedValue({ id: "off_1" });

      mockSectionFindUnique.mockResolvedValue({
        id: "sec_a",
        offeringId: "off_1",
        name: "A",
      });
      mockSessionFindUnique.mockResolvedValueOnce(null);
      mockSessionCreate.mockResolvedValue({ id: "sess_new" });

      const createRes = await createAttendanceSessionAction({
        offeringId: "off_1",
        sectionId: "sec_a",
        date: "2026-10-12",
        sessionNo: 1,
        topic: "Lecture 1",
      });
      expect(createRes).toEqual({ success: true, sessionId: "sess_new" });
      expect(mockRevalidatePath).toHaveBeenCalledWith(
        "/teach/off_1/attendance"
      );

      mockSessionFindUnique.mockResolvedValueOnce({
        id: "sess_new",
        offeringId: "off_1",
        sectionId: "sec_a",
      });
      mockEnrollmentFindMany.mockResolvedValue([{ studentId: "stu_1" }]);

      const saveRes = await saveAttendanceRecordsAction({
        offeringId: "off_1",
        sessionId: "sess_new",
        records: [
          { studentId: "stu_1", status: "PRESENT" },
          { studentId: "stu_unenrolled", status: "ABSENT" },
        ],
      });

      expect(saveRes).toEqual({ success: true, savedCount: 1 });
      expect(mockRecordUpsert).toHaveBeenCalledTimes(1);
    });

    it("enforces assertEnrolled and filters records to caller studentId in getStudentAttendanceData", async () => {
      mockAssertEnrolled.mockRejectedValueOnce(
        new ForbiddenError("Not actively enrolled.")
      );
      await expect(
        getStudentAttendanceData("off_1", "un_enrolled")
      ).rejects.toThrow(ForbiddenError);

      mockAssertEnrolled.mockResolvedValueOnce({
        sectionId: "sec_a",
        section: { name: "A" },
      });
      mockCourseOfferingFindUniqueOrThrow.mockResolvedValueOnce({
        id: "off_1",
        course: { code: "CSE 3205", title: "SE" },
      });
      mockSessionFindMany.mockResolvedValueOnce([
        {
          id: "sess_1",
          date: new Date("2026-10-12T00:00:00.000Z"),
          sessionNo: 1,
          topic: "Intro",
          records: [{ status: AttendanceStatus.PRESENT, note: null }],
        },
      ]);

      const stuData = await getStudentAttendanceData("off_1", "stu_1");
      expect(mockSessionFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { offeringId: "off_1", sectionId: "sec_a" },
          select: expect.objectContaining({
            records: expect.objectContaining({
              where: { studentId: "stu_1" },
            }),
          }),
        })
      );
      expect(stuData.stats.percentage).toBe(100);
    });
  });

  describe("CSV Export Route Auth", () => {
    it("returns 401 when unauthenticated and 403 for STUDENT", async () => {
      mockGetServerSession.mockResolvedValueOnce(null);
      const res401 = await exportAttendanceCsvRoute(
        new NextRequest("http://localhost:3000/api/teach/off_1/attendance/export"),
        { params: Promise.resolve({ offeringId: "off_1" }) }
      );
      expect(res401.status).toBe(401);

      mockGetServerSession.mockResolvedValueOnce({
        user: { id: "stu_1", role: Role.STUDENT },
      });
      const res403 = await exportAttendanceCsvRoute(
        new NextRequest("http://localhost:3000/api/teach/off_1/attendance/export"),
        { params: Promise.resolve({ offeringId: "off_1" }) }
      );
      expect(res403.status).toBe(403);
    });

    it("returns 200 CSV download for assigned TEACHER", async () => {
      mockGetServerSession.mockResolvedValueOnce({
        user: { id: "teacher_1", role: Role.TEACHER },
      });
      mockAssertOfferingTeacher.mockResolvedValue({ role: "INSTRUCTOR" });
      mockCourseOfferingFindUnique.mockResolvedValue({
        id: "off_1",
        term: "Even",
        academicYear: "2026",
        status: CourseOfferingStatus.PUBLISHED,
        course: { code: "CSE 3205", title: "SE" },
        sections: [{ id: "sec_a", name: "A" }],
      });
      mockSessionFindMany.mockResolvedValue([]);
      mockEnrollmentFindMany.mockResolvedValue([]);

      const res200 = await exportAttendanceCsvRoute(
        new NextRequest("http://localhost:3000/api/teach/off_1/attendance/export"),
        { params: Promise.resolve({ offeringId: "off_1" }) }
      );
      expect(res200.status).toBe(200);
      expect(res200.headers.get("content-type")).toContain("text/csv");
      expect(res200.headers.get("content-disposition")).toContain(
        "CSE_3205_A_Attendance"
      );
    });
  });
});
