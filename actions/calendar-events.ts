"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import {
  assertDeptAccess,
  assertOfferingTeacher,
  assertOfferingWritable,
} from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";
import { getClientIp } from "@/lib/utils/ip";
import {
  classScheduleSchema,
  createDepartmentEventSchema,
  deleteClassScheduleSchema,
  deleteDepartmentEventSchema,
  type CreateClassScheduleInput,
  type CreateDepartmentEventInput,
} from "@/lib/validations/calendar-events";

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: string };

async function getOptionalClientIp(): Promise<string | null> {
  try {
    const headerList = await headers();
    return getClientIp(headerList);
  } catch {
    return null;
  }
}

/**
 * Creates a department-wide academic calendar event.
 * Restricted to SUPER_ADMIN (any department) and DEPT_ADMIN (own department only).
 */
export async function createDepartmentEventAction(
  input: CreateDepartmentEventInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const caller = await requireRole(Role.DEPT_ADMIN, Role.SUPER_ADMIN);

    const parsed = createDepartmentEventSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ||
          "Please check your department event details.",
      };
    }

    const { departmentId, title, description, location, startAt, endAt } =
      parsed.data;

    await assertDeptAccess(caller.id, departmentId);

    const department = await prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, code: true },
    });

    if (!department) {
      throw new NotFoundError("Department not found.");
    }

    const clientIp = await getOptionalClientIp();

    const created = await prisma.$transaction(async (tx) => {
      const event = await tx.departmentEvent.create({
        data: {
          departmentId: department.id,
          title,
          description,
          location,
          startAt,
          endAt,
          createdById: caller.id,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "DEPARTMENT_EVENT_CREATED",
          objectType: "DepartmentEvent",
          objectId: event.id,
          userId: caller.id,
          description: `Created department event "${event.title}" for ${department.code}`,
          ip: clientIp,
        },
      });

      return event;
    });

    revalidatePath("/calendar");
    return { success: true, data: { id: created.id } };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create department event.",
    };
  }
}

/**
 * Deletes a department academic calendar event.
 * Restricted to SUPER_ADMIN (any department) and DEPT_ADMIN (own department only).
 */
export async function deleteDepartmentEventAction(
  eventId: string
): Promise<ActionResult> {
  try {
    const caller = await requireRole(Role.DEPT_ADMIN, Role.SUPER_ADMIN);

    const parsed = deleteDepartmentEventSchema.safeParse({ eventId });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid event ID.",
      };
    }

    const existing = await prisma.departmentEvent.findUnique({
      where: { id: parsed.data.eventId },
      select: {
        id: true,
        departmentId: true,
        title: true,
        department: { select: { code: true } },
      },
    });

    if (!existing) {
      throw new NotFoundError("Department event not found.");
    }

    await assertDeptAccess(caller.id, existing.departmentId);

    const clientIp = await getOptionalClientIp();

    await prisma.$transaction(async (tx) => {
      await tx.departmentEvent.delete({
        where: { id: existing.id },
      });

      await tx.auditLog.create({
        data: {
          action: "DEPARTMENT_EVENT_DELETED",
          objectType: "DepartmentEvent",
          objectId: existing.id,
          userId: caller.id,
          description: `Deleted department event "${existing.title}" (${existing.department.code})`,
          ip: clientIp,
        },
      });
    });

    revalidatePath("/calendar");
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to delete department event.",
    };
  }
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

async function assertCanManageOfferingSchedule(
  caller: { id: string; role: Role },
  offeringId: string
) {
  const offering = await assertOfferingWritable(offeringId);

  if (caller.role === Role.SUPER_ADMIN) {
    return offering;
  }

  if (caller.role === Role.DEPT_ADMIN) {
    await assertDeptAccess(caller.id, offering.course.departmentId);
    return offering;
  }

  if (caller.role === Role.TEACHER) {
    await assertOfferingTeacher(caller.id, offeringId, { allowTA: false });
    return offering;
  }

  throw new ForbiddenError(
    "You are not authorized to manage class schedules for this course offering."
  );
}

/**
 * Creates a weekly recurring class schedule slot for a course offering (or specific section).
 * Restricted to offering Instructor, DEPT_ADMIN of course dept, or SUPER_ADMIN.
 * Respects assertOfferingWritable (ARCHIVED offerings cannot be modified).
 */
export async function createClassScheduleAction(
  input: CreateClassScheduleInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const caller = await requireRole(
      Role.TEACHER,
      Role.DEPT_ADMIN,
      Role.SUPER_ADMIN
    );

    const parsed = classScheduleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ||
          "Please check your class schedule details.",
      };
    }

    const {
      offeringId,
      sectionId,
      dayOfWeek,
      startTime,
      endTime,
      room,
      effectiveFrom,
      effectiveTo,
    } = parsed.data;

    const offering = await assertCanManageOfferingSchedule(caller, offeringId);

    if (sectionId) {
      const section = await prisma.section.findFirst({
        where: { id: sectionId, offeringId: offering.id },
        select: { id: true },
      });
      if (!section) {
        return {
          success: false,
          error: "Selected section does not belong to this course offering.",
        };
      }
    }

    const clientIp = await getOptionalClientIp();

    const created = await prisma.$transaction(async (tx) => {
      const schedule = await tx.classSchedule.create({
        data: {
          offeringId: offering.id,
          sectionId,
          dayOfWeek,
          startTime,
          endTime,
          room,
          effectiveFrom,
          effectiveTo,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "CLASS_SCHEDULE_CREATED",
          objectType: "ClassSchedule",
          objectId: schedule.id,
          userId: caller.id,
          description: `Created class schedule (${WEEKDAY_NAMES[dayOfWeek]} ${startTime}-${endTime}) for ${offering.course.code}`,
          ip: clientIp,
        },
      });

      return schedule;
    });

    revalidatePath("/calendar");
    return { success: true, data: { id: created.id } };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create class schedule.",
    };
  }
}

/**
 * Deletes a weekly recurring class schedule slot.
 * Restricted to offering Instructor, DEPT_ADMIN of course dept, or SUPER_ADMIN.
 * Respects assertOfferingWritable.
 */
export async function deleteClassScheduleAction(
  scheduleId: string
): Promise<ActionResult> {
  try {
    const caller = await requireRole(
      Role.TEACHER,
      Role.DEPT_ADMIN,
      Role.SUPER_ADMIN
    );

    const parsed = deleteClassScheduleSchema.safeParse({ scheduleId });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid schedule ID.",
      };
    }

    const existing = await prisma.classSchedule.findUnique({
      where: { id: parsed.data.scheduleId },
      select: {
        id: true,
        offeringId: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        offering: {
          select: {
            course: { select: { code: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError("Class schedule not found.");
    }

    await assertCanManageOfferingSchedule(caller, existing.offeringId);

    const clientIp = await getOptionalClientIp();

    await prisma.$transaction(async (tx) => {
      await tx.classSchedule.delete({
        where: { id: existing.id },
      });

      await tx.auditLog.create({
        data: {
          action: "CLASS_SCHEDULE_DELETED",
          objectType: "ClassSchedule",
          objectId: existing.id,
          userId: caller.id,
          description: `Deleted class schedule (${WEEKDAY_NAMES[existing.dayOfWeek] ?? existing.dayOfWeek} ${existing.startTime}-${existing.endTime}) for ${existing.offering.course.code}`,
          ip: clientIp,
        },
      });
    });

    revalidatePath("/calendar");
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to delete class schedule.",
    };
  }
}
