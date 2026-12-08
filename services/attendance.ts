import {
  AttendanceStatus,
  CourseOfferingStatus,
  Role,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/auth/errors";
import { assertEnrolled, assertOfferingTeacher } from "@/lib/auth/guards";
import { sanitizeCsvCell } from "@/services/audit-logs";

export interface AttendanceCounts {
  present: number;
  late: number;
  excused: number;
  absent: number;
}

export interface AttendanceStats extends AttendanceCounts {
  total: number;
  attended: number;
  percentage: number;
  isLowAttendance: boolean;
}

/**
 * Pure attendance calculation helper:
 * - Attends = PRESENT + LATE + EXCUSED
 * - Percentage = 100 when total === 0, otherwise ((present + late + excused) / total) * 100 rounded to 1 decimal
 * - Low attendance flag triggers when total > 0 and percentage < 75
 */
export function calculateAttendanceStats(
  counts: AttendanceCounts
): AttendanceStats {
  const present = Math.max(0, counts.present);
  const late = Math.max(0, counts.late);
  const excused = Math.max(0, counts.excused);
  const absent = Math.max(0, counts.absent);

  const total = present + late + excused + absent;
  const attended = present + late + excused;
  const percentage =
    total === 0 ? 100 : Math.round((attended / total) * 1000) / 10;

  return {
    present,
    late,
    excused,
    absent,
    total,
    attended,
    percentage,
    isLowAttendance: total > 0 && percentage < 75,
  };
}

export interface AttendanceSessionItem {
  id: string;
  sectionId: string;
  date: string; // YYYY-MM-DD
  sessionNo: number;
  topic: string | null;
  recordedByName: string;
  recordsByStudent: Record<
    string,
    { status: AttendanceStatus; note: string | null }
  >;
}

export interface TeacherAttendanceStudentRow {
  studentId: string;
  rollNo: string;
  name: string;
  email: string;
  stats: AttendanceStats;
}

export interface OfferingAttendanceSummary {
  totalSessions: number;
  averagePercentage: number;
  lowAttendanceCount: number;
}

export interface TeacherAttendanceData {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  term: string;
  academicYear: string;
  status: CourseOfferingStatus;
  isArchived: boolean;
  sections: Array<{ id: string; name: string }>;
  selectedSectionId: string | null;
  selectedSectionName: string | null;
  sessions: AttendanceSessionItem[];
  students: TeacherAttendanceStudentRow[];
  summary: OfferingAttendanceSummary;
}

function formatIsoDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Fetches teacher/TA attendance workspace data for an offering and optional section.
 */
export async function getTeacherAttendanceData(
  offeringId: string,
  caller: { id: string; role: Role },
  sectionId?: string
): Promise<TeacherAttendanceData> {
  if (caller.role !== Role.SUPER_ADMIN) {
    await assertOfferingTeacher(caller.id, offeringId, { allowTA: true });
  }

  const offering = await prisma.courseOffering.findUnique({
    where: { id: offeringId },
    select: {
      id: true,
      term: true,
      academicYear: true,
      status: true,
      course: { select: { code: true, title: true } },
      sections: {
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      },
    },
  });

  if (!offering) {
    throw new NotFoundError("Course offering not found.");
  }

  const selectedSection =
    (sectionId && offering.sections.find((s) => s.id === sectionId)) ||
    offering.sections[0] ||
    null;

  if (!selectedSection) {
    return {
      offeringId: offering.id,
      courseCode: offering.course.code,
      courseTitle: offering.course.title,
      term: offering.term,
      academicYear: offering.academicYear,
      status: offering.status,
      isArchived: offering.status === CourseOfferingStatus.ARCHIVED,
      sections: [],
      selectedSectionId: null,
      selectedSectionName: null,
      sessions: [],
      students: [],
      summary: {
        totalSessions: 0,
        averagePercentage: 100,
        lowAttendanceCount: 0,
      },
    };
  }

  const [rawSessions, enrollments] = await Promise.all([
    prisma.attendanceSession.findMany({
      where: {
        offeringId,
        sectionId: selectedSection.id,
      },
      orderBy: [{ date: "desc" }, { sessionNo: "desc" }],
      select: {
        id: true,
        sectionId: true,
        date: true,
        sessionNo: true,
        topic: true,
        recordedBy: { select: { name: true } },
        records: {
          select: {
            studentId: true,
            status: true,
            note: true,
          },
        },
      },
    }),
    prisma.enrollment.findMany({
      where: {
        sectionId: selectedSection.id,
        status: "ACTIVE",
      },
      select: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            studentProfile: { select: { studentId: true } },
          },
        },
      },
    }),
  ]);

  const countsMap = new Map<string, AttendanceCounts>();
  const sessions: AttendanceSessionItem[] = rawSessions.map((s) => {
    const recordsByStudent: Record<
      string,
      { status: AttendanceStatus; note: string | null }
    > = {};

    for (const r of s.records) {
      recordsByStudent[r.studentId] = { status: r.status, note: r.note };
      const c = countsMap.get(r.studentId) ?? {
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
      };
      if (r.status === "PRESENT") c.present++;
      else if (r.status === "LATE") c.late++;
      else if (r.status === "EXCUSED") c.excused++;
      else if (r.status === "ABSENT") c.absent++;
      countsMap.set(r.studentId, c);
    }

    return {
      id: s.id,
      sectionId: s.sectionId,
      date: formatIsoDateOnly(s.date),
      sessionNo: s.sessionNo,
      topic: s.topic,
      recordedByName: s.recordedBy.name,
      recordsByStudent,
    };
  });

  const students: TeacherAttendanceStudentRow[] = enrollments
    .map((e) => {
      const rollNo = e.student.studentProfile?.studentId ?? "N/A";
      const counts = countsMap.get(e.student.id) ?? {
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
      };
      return {
        studentId: e.student.id,
        rollNo,
        name: e.student.name,
        email: e.student.email,
        stats: calculateAttendanceStats(counts),
      };
    })
    .sort((a, b) => a.rollNo.localeCompare(b.rollNo) || a.name.localeCompare(b.name));

  const studentsWithRecords = students.filter((s) => s.stats.total > 0);
  const averagePercentage =
    studentsWithRecords.length === 0
      ? 100
      : Math.round(
          (studentsWithRecords.reduce((sum, s) => sum + s.stats.percentage, 0) /
            studentsWithRecords.length) *
            10
        ) / 10;
  const lowAttendanceCount = studentsWithRecords.filter(
    (s) => s.stats.isLowAttendance
  ).length;

  return {
    offeringId: offering.id,
    courseCode: offering.course.code,
    courseTitle: offering.course.title,
    term: offering.term,
    academicYear: offering.academicYear,
    status: offering.status,
    isArchived: offering.status === CourseOfferingStatus.ARCHIVED,
    sections: offering.sections,
    selectedSectionId: selectedSection.id,
    selectedSectionName: selectedSection.name,
    sessions,
    students,
    summary: {
      totalSessions: sessions.length,
      averagePercentage,
      lowAttendanceCount,
    },
  };
}

export interface StudentAttendanceSessionRecord {
  sessionId: string;
  date: string;
  sessionNo: number;
  topic: string | null;
  status: AttendanceStatus | null;
  note: string | null;
}

export interface StudentAttendanceData {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  sectionName: string;
  stats: AttendanceStats;
  sessions: StudentAttendanceSessionRecord[];
}

/**
 * Fetches an enrolled student's own attendance records and stats for an offering.
 */
export async function getStudentAttendanceData(
  offeringId: string,
  studentId: string
): Promise<StudentAttendanceData> {
  const enrollment = await assertEnrolled(studentId, offeringId);

  const [offering, rawSessions] = await Promise.all([
    prisma.courseOffering.findUniqueOrThrow({
      where: { id: offeringId },
      select: {
        id: true,
        course: { select: { code: true, title: true } },
      },
    }),
    prisma.attendanceSession.findMany({
      where: {
        offeringId,
        sectionId: enrollment.sectionId,
      },
      orderBy: [{ date: "desc" }, { sessionNo: "desc" }],
      select: {
        id: true,
        date: true,
        sessionNo: true,
        topic: true,
        records: {
          where: { studentId },
          select: {
            status: true,
            note: true,
          },
        },
      },
    }),
  ]);

  const counts: AttendanceCounts = {
    present: 0,
    late: 0,
    excused: 0,
    absent: 0,
  };

  const sessions: StudentAttendanceSessionRecord[] = rawSessions.map((s) => {
    const rec = s.records[0] ?? null;
    if (rec) {
      if (rec.status === "PRESENT") counts.present++;
      else if (rec.status === "LATE") counts.late++;
      else if (rec.status === "EXCUSED") counts.excused++;
      else if (rec.status === "ABSENT") counts.absent++;
    }

    return {
      sessionId: s.id,
      date: formatIsoDateOnly(s.date),
      sessionNo: s.sessionNo,
      topic: s.topic,
      status: rec?.status ?? null,
      note: rec?.note ?? null,
    };
  });

  return {
    offeringId: offering.id,
    courseCode: offering.course.code,
    courseTitle: offering.course.title,
    sectionName: enrollment.section.name,
    stats: calculateAttendanceStats(counts),
    sessions,
  };
}

/**
 * Computes offering-wide attendance summary across all sections (reused by T4b analytics).
 */
export async function getOfferingAttendanceSummary(
  offeringId: string
): Promise<OfferingAttendanceSummary> {
  const sessions = await prisma.attendanceSession.findMany({
    where: { offeringId },
    select: {
      id: true,
      records: {
        select: {
          studentId: true,
          status: true,
        },
      },
    },
  });

  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      averagePercentage: 100,
      lowAttendanceCount: 0,
    };
  }

  const byStudent = new Map<string, AttendanceCounts>();
  for (const s of sessions) {
    for (const r of s.records) {
      const c = byStudent.get(r.studentId) ?? {
        present: 0,
        late: 0,
        excused: 0,
        absent: 0,
      };
      if (r.status === "PRESENT") c.present++;
      else if (r.status === "LATE") c.late++;
      else if (r.status === "EXCUSED") c.excused++;
      else if (r.status === "ABSENT") c.absent++;
      byStudent.set(r.studentId, c);
    }
  }

  const studentStats = Array.from(byStudent.values()).map((c) =>
    calculateAttendanceStats(c)
  );
  if (studentStats.length === 0) {
    return {
      totalSessions: sessions.length,
      averagePercentage: 100,
      lowAttendanceCount: 0,
    };
  }

  const averagePercentage =
    Math.round(
      (studentStats.reduce((sum, st) => sum + st.percentage, 0) /
        studentStats.length) *
        10
    ) / 10;
  const lowAttendanceCount = studentStats.filter(
    (st) => st.isLowAttendance
  ).length;

  return {
    totalSessions: sessions.length,
    averagePercentage,
    lowAttendanceCount,
  };
}

/**
 * Generates an injection-safe CSV report for a section's attendance data.
 */
export function generateAttendanceCsv(data: TeacherAttendanceData): string {
  const orderedSessions = [...data.sessions].reverse();
  const headers = [
    "Student ID",
    "Student Name",
    "Email",
    "Section",
    "Sessions Recorded",
    "Present",
    "Late",
    "Excused",
    "Absent",
    "Attendance (%)",
    "Low Attendance (<75%)",
    ...orderedSessions.map((s) => `${s.date} (#${s.sessionNo})`),
  ];

  const lines: string[] = [headers.map((h) => sanitizeCsvCell(h)).join(",")];

  for (const stu of data.students) {
    const row = [
      stu.rollNo,
      stu.name,
      stu.email,
      data.selectedSectionName ?? "",
      stu.stats.total,
      stu.stats.present,
      stu.stats.late,
      stu.stats.excused,
      stu.stats.absent,
      stu.stats.percentage,
      stu.stats.isLowAttendance ? "YES" : "NO",
      ...orderedSessions.map(
        (s) => s.recordsByStudent[stu.studentId]?.status ?? ""
      ),
    ];
    lines.push(row.map((cell) => sanitizeCsvCell(cell)).join(","));
  }

  return lines.join("\n");
}
