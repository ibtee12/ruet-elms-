import * as React from "react";
import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getSupportTicketDetail } from "@/services/support";
import { TicketDetailView } from "@/components/support/ticket-detail-view";

export const metadata: Metadata = {
  title: "Support Ticket Detail | RUET ELMS",
  description: "View support ticket conversation and status updates.",
};

export default async function SupportTicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const caller = await requireUser();
  const { ticketId } = await params;

  const ticket = await getSupportTicketDetail(ticketId, {
    id: caller.id,
    role: caller.role,
  });

  return <TicketDetailView ticket={ticket} />;
}
