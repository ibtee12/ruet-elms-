import * as React from "react";
import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getSupportTickets } from "@/services/support";
import { PageHeader } from "@/components/shared/page-header";
import { SupportPortalView } from "@/components/support/support-portal-view";

export const metadata: Metadata = {
  title: "Help & Support | RUET ELMS",
  description:
    "Submit help requests, track support tickets, and communicate with administrators.",
};

export default async function SupportPortalPage() {
  const caller = await requireUser();
  const data = await getSupportTickets({ id: caller.id, role: caller.role });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help & Support"
        subtitle={
          data.isAdmin
            ? "Review, respond to, and resolve support requests from students and faculty"
            : "Submit technical, academic, or enrollment support requests and track updates"
        }
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Support" },
        ]}
      />

      <SupportPortalView data={data} />
    </div>
  );
}
