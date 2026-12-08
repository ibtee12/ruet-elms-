"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { NotificationType, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole, requireUser } from "@/lib/auth/session";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/auth/errors";
import { getClientIp } from "@/lib/utils/ip";
import { createNotification } from "@/lib/notifications";
import { isSupportAdmin } from "@/services/support";
import {
  createSupportTicketSchema,
  replySupportTicketSchema,
  updateSupportTicketStatusSchema,
  CreateSupportTicketInput,
  ReplySupportTicketInput,
  UpdateSupportTicketStatusInput,
} from "@/lib/validations/support";

async function getSafeClientIp(): Promise<string> {
  try {
    const headerList = await headers();
    return getClientIp(headerList);
  } catch {
    return "127.0.0.1";
  }
}

export async function createSupportTicketAction(
  input: CreateSupportTicketInput
) {
  const caller = await requireUser();
  const parsed = createSupportTicketSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid support ticket input."
    );
  }

  const { subject, description, category, priority } = parsed.data;
  const ip = await getSafeClientIp();

  const ticket = await prisma.$transaction(async (tx) => {
    const created = await tx.supportTicket.create({
      data: {
        subject,
        description,
        category,
        priority,
        status: "OPEN",
        createdById: caller.id,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "SUPPORT_TICKET_CREATED",
        objectType: "SupportTicket",
        objectId: created.id,
        description: `Created support ticket #${created.ticketNo}: ${subject}`,
        ip,
      },
    });

    return created;
  });

  revalidatePath("/support");

  return {
    success: true,
    ticketId: ticket.id,
    ticketNo: ticket.ticketNo,
  };
}

export async function replySupportTicketAction(input: ReplySupportTicketInput) {
  const caller = await requireUser();
  const parsed = replySupportTicketSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid reply payload."
    );
  }

  const { ticketId, body } = parsed.data;

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: {
      id: true,
      ticketNo: true,
      subject: true,
      createdById: true,
    },
  });

  if (!ticket) {
    throw new NotFoundError("Support ticket not found.");
  }

  const callerIsAdmin = isSupportAdmin(caller.role);
  if (ticket.createdById !== caller.id && !callerIsAdmin) {
    throw new ForbiddenError(
      "You are not authorized to reply to this support ticket."
    );
  }

  const ip = await getSafeClientIp();

  const message = await prisma.$transaction(async (tx) => {
    const createdMsg = await tx.supportTicketMessage.create({
      data: {
        ticketId: ticket.id,
        authorId: caller.id,
        body,
      },
    });

    await tx.supportTicket.update({
      where: { id: ticket.id },
      data: { updatedAt: new Date() },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "SUPPORT_TICKET_REPLIED",
        objectType: "SupportTicket",
        objectId: ticket.id,
        description: `Replied to support ticket #${ticket.ticketNo}.`,
        ip,
      },
    });

    return createdMsg;
  });

  if (callerIsAdmin && ticket.createdById !== caller.id) {
    try {
      await createNotification({
        userId: ticket.createdById,
        type: NotificationType.GENERAL,
        title: `New reply on Ticket #${ticket.ticketNo}`,
        message: `${caller.name} replied to "${ticket.subject}".`,
        link: `/support/${ticket.id}`,
      });
    } catch (err) {
      console.error("[Support] Failed to dispatch reply notification:", err);
    }
  }

  revalidatePath("/support");
  revalidatePath(`/support/${ticket.id}`);

  return {
    success: true,
    messageId: message.id,
  };
}

export async function updateSupportTicketStatusAction(
  input: UpdateSupportTicketStatusInput
) {
  const caller = await requireRole(Role.DEPT_ADMIN, Role.SUPER_ADMIN);
  const parsed = updateSupportTicketStatusSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid status update payload."
    );
  }

  const { ticketId, status } = parsed.data;

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    select: {
      id: true,
      ticketNo: true,
      subject: true,
      status: true,
      createdById: true,
    },
  });

  if (!ticket) {
    throw new NotFoundError("Support ticket not found.");
  }

  const ip = await getSafeClientIp();
  const resolvedAt = status === "RESOLVED" ? new Date() : null;

  await prisma.$transaction(async (tx) => {
    await tx.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status,
        resolvedAt,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "SUPPORT_TICKET_STATUS_UPDATED",
        objectType: "SupportTicket",
        objectId: ticket.id,
        description: `Changed ticket #${ticket.ticketNo} status from ${ticket.status} to ${status}.`,
        ip,
      },
    });
  });

  if (
    ticket.createdById !== caller.id &&
    (status === "IN_PROGRESS" || status === "RESOLVED")
  ) {
    const label = status === "RESOLVED" ? "Resolved" : "In Progress";
    try {
      await createNotification({
        userId: ticket.createdById,
        type: NotificationType.GENERAL,
        title: `Ticket #${ticket.ticketNo} marked ${label}`,
        message: `Your support ticket "${ticket.subject}" is now ${label}.`,
        link: `/support/${ticket.id}`,
      });
    } catch (err) {
      console.error("[Support] Failed to dispatch status notification:", err);
    }
  }

  revalidatePath("/support");
  revalidatePath(`/support/${ticket.id}`);

  return {
    success: true,
    status,
  };
}
