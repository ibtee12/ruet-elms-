import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  NotificationType,
  Role,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "@prisma/client";
import { ForbiddenError } from "@/lib/auth/errors";

const {
  mockRequireUser,
  mockRequireRole,
  mockRevalidatePath,
  mockHeaders,
  mockCreateNotification,
  mockTicketFindMany,
  mockTicketFindUnique,
  mockTicketCreate,
  mockTicketUpdate,
  mockMessageCreate,
  mockAuditLogCreate,
  mockTransaction,
} = vi.hoisted(() => {
  const ticketCreate = vi.fn();
  const ticketUpdate = vi.fn();
  const messageCreate = vi.fn();
  const auditLogCreate = vi.fn();
  const tx = {
    supportTicket: {
      create: ticketCreate,
      update: ticketUpdate,
    },
    supportTicketMessage: {
      create: messageCreate,
    },
    auditLog: {
      create: auditLogCreate,
    },
  };
  return {
    mockRequireUser: vi.fn(),
    mockRequireRole: vi.fn(),
    mockRevalidatePath: vi.fn(),
    mockHeaders: vi.fn(),
    mockCreateNotification: vi.fn(),
    mockTicketFindMany: vi.fn(),
    mockTicketFindUnique: vi.fn(),
    mockTicketCreate: ticketCreate,
    mockTicketUpdate: ticketUpdate,
    mockMessageCreate: messageCreate,
    mockAuditLogCreate: auditLogCreate,
    mockTransaction: vi.fn(async (cb: (txArg: typeof tx) => Promise<unknown>) =>
      cb(tx)
    ),
  };
});

vi.mock("@/lib/auth/session", () => ({
  requireUser: mockRequireUser,
  requireRole: mockRequireRole,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/notifications", () => ({
  createNotification: mockCreateNotification,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    supportTicket: {
      findMany: mockTicketFindMany,
      findUnique: mockTicketFindUnique,
      create: mockTicketCreate,
      update: mockTicketUpdate,
    },
    supportTicketMessage: {
      create: mockMessageCreate,
    },
    auditLog: {
      create: mockAuditLogCreate,
    },
    $transaction: mockTransaction,
  },
}));

import {
  createSupportTicketSchema,
  replySupportTicketSchema,
  updateSupportTicketStatusSchema,
} from "@/lib/validations/support";
import { getSupportTickets, getSupportTicketDetail } from "@/services/support";
import {
  createSupportTicketAction,
  replySupportTicketAction,
  updateSupportTicketStatusAction,
} from "@/actions/support";

describe("T5: Help & Support Ticket System (v1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(new Headers({ "x-forwarded-for": "127.0.0.1" }));
    mockCreateNotification.mockResolvedValue({ id: "notif_1" });
  });

  describe("Zod Validation", () => {
    it("validates ticket creation, reply, and rejects unsupported CLOSED status", () => {
      expect(
        createSupportTicketSchema.safeParse({
          subject: "Cannot enroll",
          description: "Join code says invalid even though it is published.",
          category: "ENROLLMENT",
          priority: "HIGH",
        }).success
      ).toBe(true);

      expect(
        createSupportTicketSchema.safeParse({
          subject: "Hi",
          description: "short",
          category: "TECHNICAL",
        }).success
      ).toBe(false);

      expect(
        replySupportTicketSchema.safeParse({ ticketId: "t1", body: "   " })
          .success
      ).toBe(false);

      expect(
        updateSupportTicketStatusSchema.safeParse({
          ticketId: "t1",
          status: "IN_PROGRESS",
        }).success
      ).toBe(true);

      expect(
        updateSupportTicketStatusSchema.safeParse({
          ticketId: "t1",
          status: "CLOSED",
        }).success
      ).toBe(false);
    });
  });

  describe("RBAC Isolation", () => {
    it("scopes getSupportTickets to own tickets for STUDENT and all tickets for DEPT_ADMIN", async () => {
      mockTicketFindMany
        .mockResolvedValueOnce([{ status: TicketStatus.OPEN }])
        .mockResolvedValueOnce([]);

      const stuRes = await getSupportTickets({
        id: "stu_a",
        role: Role.STUDENT,
      });
      expect(stuRes.isAdmin).toBe(false);
      expect(mockTicketFindMany).toHaveBeenNthCalledWith(1, {
        where: { createdById: "stu_a" },
        select: { status: true },
      });

      vi.clearAllMocks();
      mockTicketFindMany
        .mockResolvedValueOnce([
          { status: TicketStatus.OPEN },
          { status: TicketStatus.RESOLVED },
        ])
        .mockResolvedValueOnce([]);

      const adminRes = await getSupportTickets({
        id: "dept_admin_1",
        role: Role.DEPT_ADMIN,
      });
      expect(adminRes.isAdmin).toBe(true);
      expect(adminRes.counts).toEqual({
        total: 2,
        open: 1,
        inProgress: 0,
        resolved: 1,
      });
      expect(mockTicketFindMany).toHaveBeenNthCalledWith(1, {
        where: {},
        select: { status: true },
      });
    });

    it("prevents Student B from viewing or replying to Student A's ticket", async () => {
      const now = new Date("2026-12-08T10:00:00.000Z");
      mockTicketFindUnique.mockResolvedValue({
        id: "ticket_a",
        ticketNo: 101,
        subject: "Private Issue",
        description: "Only Student A and admins should read this.",
        category: TicketCategory.ACCOUNT,
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.OPEN,
        createdById: "stu_a",
        resolvedAt: null,
        createdAt: now,
        updatedAt: now,
        createdBy: {
          id: "stu_a",
          name: "Student A",
          email: "a@student.ruet.ac.bd",
          role: Role.STUDENT,
        },
        messages: [],
      });

      await expect(
        getSupportTicketDetail("ticket_a", { id: "stu_b", role: Role.STUDENT })
      ).rejects.toThrow(ForbiddenError);

      mockRequireUser.mockResolvedValue({ id: "stu_b", role: Role.STUDENT });
      await expect(
        replySupportTicketAction({
          ticketId: "ticket_a",
          body: "Trying to reply",
        })
      ).rejects.toThrow(ForbiddenError);
    });

    it("prevents non-admins from updating ticket status", async () => {
      mockRequireRole.mockRejectedValue(new ForbiddenError("Access denied."));

      await expect(
        updateSupportTicketStatusAction({
          ticketId: "ticket_a",
          status: "RESOLVED",
        })
      ).rejects.toThrow(ForbiddenError);
      expect(mockTransaction).not.toHaveBeenCalled();
    });
  });

  describe("Ticket Creation, Replies & Status Lifecycle", () => {
    it("creates ticket in OPEN status with AuditLog", async () => {
      mockRequireUser.mockResolvedValue({
        id: "stu_a",
        name: "Student A",
        role: Role.STUDENT,
      });
      mockTicketCreate.mockResolvedValue({ id: "ticket_new", ticketNo: 12 });

      const res = await createSupportTicketAction({
        subject: "Grade missing",
        description: "My graded quiz score is not visible in the gradebook.",
        category: "ACADEMIC",
        priority: "HIGH",
      });

      expect(res).toEqual({
        success: true,
        ticketId: "ticket_new",
        ticketNo: 12,
      });
      expect(mockTicketCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: "OPEN",
          createdById: "stu_a",
          priority: "HIGH",
        }),
      });
      expect(mockAuditLogCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "SUPPORT_TICKET_CREATED",
            objectId: "ticket_new",
          }),
        })
      );
      expect(mockRevalidatePath).toHaveBeenCalledWith("/support");
    });

    it("transitions OPEN -> IN_PROGRESS -> RESOLVED and notifies requester", async () => {
      mockRequireRole.mockResolvedValue({
        id: "admin_1",
        name: "Super Admin",
        role: Role.SUPER_ADMIN,
      });
      mockTicketFindUnique.mockResolvedValue({
        id: "ticket_1",
        ticketNo: 5,
        subject: "Login issue",
        status: TicketStatus.OPEN,
        createdById: "stu_a",
      });

      await updateSupportTicketStatusAction({
        ticketId: "ticket_1",
        status: "IN_PROGRESS",
      });

      expect(mockTicketUpdate).toHaveBeenCalledWith({
        where: { id: "ticket_1" },
        data: { status: "IN_PROGRESS", resolvedAt: null },
      });
      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "stu_a",
          type: NotificationType.GENERAL,
          link: "/support/ticket_1",
        })
      );

      vi.clearAllMocks();
      mockRequireRole.mockResolvedValue({
        id: "admin_1",
        name: "Super Admin",
        role: Role.SUPER_ADMIN,
      });
      mockTicketFindUnique.mockResolvedValue({
        id: "ticket_1",
        ticketNo: 5,
        subject: "Login issue",
        status: TicketStatus.IN_PROGRESS,
        createdById: "stu_a",
      });

      await updateSupportTicketStatusAction({
        ticketId: "ticket_1",
        status: "RESOLVED",
      });

      const updateCall = mockTicketUpdate.mock.calls[0][0];
      expect(updateCall.data.status).toBe("RESOLVED");
      expect(updateCall.data.resolvedAt).toBeInstanceOf(Date);
      expect(mockCreateNotification).toHaveBeenCalledTimes(1);
    });

    it("notifies requester when an admin posts a reply", async () => {
      mockRequireUser.mockResolvedValue({
        id: "admin_1",
        name: "Dept Admin",
        role: Role.DEPT_ADMIN,
      });
      mockTicketFindUnique.mockResolvedValue({
        id: "ticket_1",
        ticketNo: 5,
        subject: "Login issue",
        createdById: "stu_a",
      });
      mockMessageCreate.mockResolvedValue({ id: "msg_1" });

      const res = await replySupportTicketAction({
        ticketId: "ticket_1",
        body: "We have reset your enrollment section.",
      });

      expect(res).toEqual({ success: true, messageId: "msg_1" });
      expect(mockCreateNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "stu_a",
          link: "/support/ticket_1",
        })
      );
      expect(mockRevalidatePath).toHaveBeenCalledWith("/support/ticket_1");
    });
  });
});
