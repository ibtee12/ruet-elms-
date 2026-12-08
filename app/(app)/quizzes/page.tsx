import * as React from "react";
import { Metadata } from "next";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getStudentGlobalQuizzesData } from "@/services/global-hubs";
import { PageHeader } from "@/components/shared/page-header";
import { StudentGlobalQuizzesView } from "@/components/course/student-global-quizzes-view";

export const metadata: Metadata = {
  title: "Quizzes & Assessments | RUET ELMS",
  description:
    "Browse upcoming, open, and completed online quizzes across all enrolled courses.",
};

export default async function GlobalQuizzesPage() {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const data = await getStudentGlobalQuizzesData(caller.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quizzes & Objective Tests"
        subtitle="View open, upcoming, and past quizzes across your enrolled courses"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Quizzes" },
        ]}
      />

      <StudentGlobalQuizzesView data={data} />
    </div>
  );
}
