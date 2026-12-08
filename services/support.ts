import {
  Prisma,
  Role,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ForbiddenError, NotFoundError } from "@/lib/auth/errors";

export function isSupportAdmin(role: Role): boolean {
  return role === Role.DEPT_ADMIN || role === Role.SUPER_ADMIN;
}

export interface SupportTicketSummaryItem {
  id: string;
  ticketNo: number;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdById: string;
  createdByName: string;
  createdByEmail: string;
  createdByRole: Role;
  messageCount: number;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketsPortalData {
  isAdmin: boolean;
  counts: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
  };
  tickets: SupportTicketSummaryItem[];
}

export interface SupportTicketFilterParams {
  status?: TicketStatus;
  category?: TicketCategory;
  priority?: TicketPriority;
  search?: string;
}

/**
 * Fetches support tickets visible to the caller:
 * - STUDENT / TEACHER: own tickets only
 * - DEPT_ADMIN / SUPER_ADMIN: all tickets
 */
export async function getSupportTickets(
  caller: { id: string; role: Role },
  filters: SupportTicketFilterParams = {}
): Promise<SupportTicketsPortalData> {
  const isAdmin = isSupportAdmin(caller.role);
  const scopeWhere: Prisma.SupportTicketWhereInput = isAdmin
    ? {}
    : { createdById: caller.id };

  const filterWhere: Prisma.SupportTicketWhereInput = { ...scopeWhere };
  if (filters.status) filterWhere.status = filters.status;
  if (filters.category) filterWhere.category = filters.category;
  if (filters.priority) filterWhere.priority = filters.priority;

  const trimmedSearch = filters.search?.trim();
  if (trimmedSearch) {
    filterWhere.OR = [
      { subject: { contains: trimmedSearch, mode: "insensitive" } },
      { description: { contains: trimmedSearch, mode: "insensitive" } },
    ];
  }

  const [allScopedStatuses, rawTickets] = await Promise.all([
    prisma.supportTicket.findMany({
      where: scopeWhere,
      select: { status: true },
    }),
    prisma.supportTicket.findMany({
      where: filterWhere,
      orderBy: { updatedAt: "desc" },
      include: {
        createdBy: {
          select: { name: true, email: true, role: true },
        },
        _count: {
          select: { messages: true },
        },
      },
    }),
  ]);

  let open = 0;
  let inProgress = 0;
  let resolved = 0;
  for (const row of allScopedStatuses) {
    if (row.status === "OPEN") open++;
    else if (row.status === "IN_PROGRESS") inProgress++;
    else if (row.status === "RESOLVED") resolved++;
  }

  return {
    isAdmin,
    counts: {
      total: allScopedStatuses.length,
      open,
      inProgress,
      resolved,
    },
    tickets: rawTickets.map((t) => ({
      id: t.id,
      ticketNo: t.ticketNo,
      subject: t.subject,
      category: t.category,
      priority: t.priority,
      status: t.status,
      createdById: t.createdById,
      createdByName: t.createdBy.name,
      createdByEmail: t.createdBy.email,
      createdByRole: t.createdBy.role,
      messageCount: t._count.messages,
      resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
  };
}

export interface SupportTicketMessageItem {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: Role;
  body: string;
  createdAt: string;
}

export interface SupportTicketDetailData {
  id: string;
  ticketNo: number;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdById: string;
  createdByName: string;
  createdByEmail: string;
  createdByRole: Role;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isAdmin: boolean;
  messages: SupportTicketMessageItem[];
}

/**
 * Fetches a single support ticket detail + conversation thread.
 * Accessible ONLY to the ticket creator or DEPT_ADMIN / SUPER_ADMIN.
 */
export async function getSupportTicketDetail(
  ticketId: string,
  caller: { id: string; role: Role }
): Promise<SupportTicketDetailData> {
  const isAdmin = isSupportAdmin(caller.role);

  const ticket = await prisma.supportTicket.findUnique({
    where: { id: ticketId },
    include: {
      createdBy: {
        select: { id: true, name: true, email: true, role: true },
      },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          author: {
            select: { id: true, name: true, role: true },
          },
        },
      },
    },
  });

  if (!ticket) {
    throw new NotFoundError("Support ticket not found.");
  }

  if (ticket.createdById !== caller.id && !isAdmin) {
    throw new ForbiddenError(
      "You do not have permission to view this support ticket."
    );
  }

  return {
    id: ticket.id,
    ticketNo: ticket.ticketNo,
    subject: ticket.subject,
    description: ticket.description,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    createdById: ticket.createdById,
    createdByName: ticket.createdBy.name,
    createdByEmail: ticket.createdBy.email,
    createdByRole: ticket.createdBy.role,
    resolvedAt: ticket.resolvedAt ? ticket.resolvedAt.toISOString() : null,
    createdAt: ticket.createdAt.toISOString(),
    updatedAt: ticket.updatedAt.toISOString(),
    isAdmin,
    messages: ticket.messages.map((m) => ({
      id: m.id,
      authorId: m.authorId,
      authorName: m.author.name,
      authorRole: m.author.role,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}
