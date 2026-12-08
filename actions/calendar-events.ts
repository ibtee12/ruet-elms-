"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { assertDeptAccess } from "@/lib/auth/guards";
import { NotFoundError } from "@/lib/auth/errors";
import { getClientIp } from "@/lib/utils/ip";
import {
  createDepartmentEventSchema,
  deleteDepartmentEventSchema,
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
