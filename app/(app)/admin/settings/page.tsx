import * as React from "react";
import { Metadata } from "next";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getAllSystemSettings } from "@/services/settings";
import { PageHeader } from "@/components/shared/page-header";
import { SystemSettingsManager } from "@/components/admin/system-settings-manager";

export const metadata: Metadata = {
  title: "Global System Settings | RUET ELMS",
  description:
    "Configure platform upload limits, progress weights, risk thresholds, reminder schedules, and institution profile.",
};

export default async function AdminSettingsPage() {
  await requireRole(Role.SUPER_ADMIN);
  const initialState = await getAllSystemSettings();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global System Settings"
        subtitle="Manage platform-wide upload policies, analytics weights, risk detection thresholds, deadline reminders, and institution metadata"
        breadcrumbs={[
          { label: "Admin Dashboard", href: "/admin" },
          { label: "System Settings" },
        ]}
      />

      <SystemSettingsManager initialState={initialState} />
    </div>
  );
}
