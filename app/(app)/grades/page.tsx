import * as React from "react";
import { Metadata } from "next";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getStudentGlobalGradesData } from "@/services/global-hubs";
import { PageHeader } from "@/components/shared/page-header";
import { StudentGlobalGradesView } from "@/components/course/student-global-grades-view";

export const metadata: Metadata = {
  title: "Academic Grades & Performance | RUET ELMS",
  description:
    "View assignment and quiz grade summaries across all enrolled course offerings.",
};

export default async function GlobalGradesPage() {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const data = await getStudentGlobalGradesData(caller.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Grades & Performance"
        subtitle="Track your assignment and quiz performance across all enrolled courses"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Grades" },
        ]}
      />

      <StudentGlobalGradesView data={data} />
    </div>
  );
}
