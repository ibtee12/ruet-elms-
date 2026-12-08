"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import {
  assertOfferingTeacher,
  assertOfferingWritable,
} from "@/lib/auth/guards";
import { NotFoundError, ValidationError } from "@/lib/auth/errors";
import { getClientIp } from "@/lib/utils/ip";
import {
  createAttendanceSessionSchema,
  saveAttendanceRecordsSchema,
  deleteAttendanceSessionSchema,
  CreateAttendanceSessionInput,
  SaveAttendanceRecordsInput,
  DeleteAttendanceSessionInput,
} from "@/lib/validations/attendance";

async function getSafeClientIp(): Promise<string> {
  try {
    const headerList = await headers();
    return getClientIp(headerList);
  } catch {
    return "127.0.0.1";
  }
}

function revalidateAttendancePaths(offeringId: string) {
  revalidatePath(`/teach/${offeringId}/attendance`);
  revalidatePath(`/courses/${offeringId}/attendance`);
  revalidatePath(`/teach/${offeringId}/analytics`);
}

export async function createAttendanceSessionAction(
  input: CreateAttendanceSessionInput
) {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const parsed = createAttendanceSessionSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid attendance session payload."
    );
  }

  const { offeringId, sectionId, date, sessionNo, topic } = parsed.data;

  if (caller.role !== Role.SUPER_ADMIN) {
    await assertOfferingTeacher(caller.id, offeringId, { allowTA: true });
  }
  await assertOfferingWritable(offeringId);

  const section = await prisma.section.findUnique({
    where: { id: sectionId },
    select: { id: true, offeringId: true, name: true },
  });

  if (!section || section.offeringId !== offeringId) {
    throw new NotFoundError("Section not found for this course offering.");
  }

  const sessionDate = new Date(`${date}T00:00:00.000Z`);

  const existing = await prisma.attendanceSession.findUnique({
    where: {
      sectionId_date_sessionNo: {
        sectionId,
        date: sessionDate,
        sessionNo,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new ValidationError(
      `Session #${sessionNo} on ${date} already exists for Section ${section.name}.`
    );
  }

  const ip = await getSafeClientIp();

  const created = await prisma.$transaction(async (tx) => {
    const session = await tx.attendanceSession.create({
      data: {
        offeringId,
        sectionId,
        date: sessionDate,
        sessionNo,
        topic: topic || null,
        recordedById: caller.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "ATTENDANCE_SESSION_CREATED",
        objectType: "AttendanceSession",
        objectId: session.id,
        description: `Created attendance session #${sessionNo} on ${date} for Section ${section.name}.`,
        ip,
      },
    });

    return session;
  });

  revalidateAttendancePaths(offeringId);

  return {
    success: true,
    sessionId: created.id,
  };
}

export async function saveAttendanceRecordsAction(
  input: SaveAttendanceRecordsInput
) {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const parsed = saveAttendanceRecordsSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid attendance records payload."
    );
  }

  const { offeringId, sessionId, records } = parsed.data;

  if (caller.role !== Role.SUPER_ADMIN) {
    await assertOfferingTeacher(caller.id, offeringId, { allowTA: true });
  }
  await assertOfferingWritable(offeringId);

  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    select: { id: true, offeringId: true, sectionId: true },
  });

  if (!session || session.offeringId !== offeringId) {
    throw new NotFoundError(
      "Attendance session not found for this course offering."
    );
  }

  // Ensure every studentId is actively enrolled in this section
  const activeEnrollments = await prisma.enrollment.findMany({
    where: {
      sectionId: session.sectionId,
      status: "ACTIVE",
      studentId: { in: records.map((r) => r.studentId) },
    },
    select: { studentId: true },
  });
  const enrolledSet = new Set(activeEnrollments.map((e) => e.studentId));
  const validRecords = records.filter((r) => enrolledSet.has(r.studentId));

  if (validRecords.length === 0) {
    throw new ValidationError(
      "No actively enrolled students found for the submitted attendance records."
    );
  }

  const ip = await getSafeClientIp();

  await prisma.$transaction(async (tx) => {
    for (const rec of validRecords) {
      await tx.attendanceRecord.upsert({
        where: {
          sessionId_studentId: {
            sessionId: session.id,
            studentId: rec.studentId,
          },
        },
        update: {
          status: rec.status,
          note: rec.note || null,
        },
        create: {
          sessionId: session.id,
          studentId: rec.studentId,
          status: rec.status,
          note: rec.note || null,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "ATTENDANCE_RECORDED",
        objectType: "AttendanceSession",
        objectId: session.id,
        description: `Saved ${validRecords.length} attendance record(s) for session ${session.id}.`,
        ip,
      },
    });
  });

  revalidateAttendancePaths(offeringId);

  return {
    success: true,
    savedCount: validRecords.length,
  };
}

export async function deleteAttendanceSessionAction(
  input: DeleteAttendanceSessionInput
) {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const parsed = deleteAttendanceSessionSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid session delete request."
    );
  }

  const { offeringId, sessionId } = parsed.data;

  if (caller.role !== Role.SUPER_ADMIN) {
    await assertOfferingTeacher(caller.id, offeringId, { allowTA: true });
  }
  await assertOfferingWritable(offeringId);

  const session = await prisma.attendanceSession.findUnique({
    where: { id: sessionId },
    select: { id: true, offeringId: true, date: true, sessionNo: true },
  });

  if (!session || session.offeringId !== offeringId) {
    throw new NotFoundError(
      "Attendance session not found for this course offering."
    );
  }

  const ip = await getSafeClientIp();

  await prisma.$transaction(async (tx) => {
    await tx.attendanceSession.delete({
      where: { id: session.id },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "ATTENDANCE_SESSION_DELETED",
        objectType: "AttendanceSession",
        objectId: session.id,
        description: `Deleted attendance session #${session.sessionNo} (${session.date.toISOString().slice(0, 10)}).`,
        ip,
      },
    });
  });

  revalidateAttendancePaths(offeringId);

  return { success: true };
}
