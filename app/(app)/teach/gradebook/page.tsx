import * as React from "react";
import { Metadata } from "next";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getTeacherGlobalHubData } from "@/services/global-hubs";
import { PageHeader } from "@/components/shared/page-header";
import { TeacherGlobalHubView } from "@/components/course/teacher-global-hub-view";

export const metadata: Metadata = {
  title: "Faculty Gradebook & Mark Sheets | RUET ELMS",
  description:
    "Open course gradebooks, review pending submissions, and export mark sheets.",
};

export default async function TeachGradebookHubPage() {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const data = await getTeacherGlobalHubData(
    caller.id,
    caller.role === Role.SUPER_ADMIN
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Gradebook & Mark Sheets"
        subtitle="Select a course offering to inspect student grade matrices and export mark sheets"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Teaching Portal", href: "/teach" },
          { label: "Gradebook" },
        ]}
      />

      <TeacherGlobalHubView mode="gradebook" data={data} />
    </div>
  );
}
