import * as React from "react";
import { Metadata } from "next";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getTeacherGlobalHubData } from "@/services/global-hubs";
import { PageHeader } from "@/components/shared/page-header";
import { TeacherGlobalHubView } from "@/components/course/teacher-global-hub-view";

export const metadata: Metadata = {
  title: "Assignment Management & Grading | RUET ELMS",
  description:
    "Manage assignments, upcoming deadlines, and ungraded submissions across your courses.",
};

export default async function TeachAssignmentsHubPage() {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const data = await getTeacherGlobalHubData(
    caller.id,
    caller.role === Role.SUPER_ADMIN
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assignment Management & Grading"
        subtitle="Select a course offering to manage assignments or jump directly into pending grading"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Teaching Portal", href: "/teach" },
          { label: "Assignments" },
        ]}
      />

      <TeacherGlobalHubView mode="assignments" data={data} />
    </div>
  );
}
