import * as React from "react";
import { Metadata } from "next";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getTeacherGlobalHubData } from "@/services/global-hubs";
import { PageHeader } from "@/components/shared/page-header";
import { TeacherGlobalHubView } from "@/components/course/teacher-global-hub-view";

export const metadata: Metadata = {
  title: "Quiz Creation & Assessment | RUET ELMS",
  description:
    "Manage online quizzes, active assessment windows, and results across your courses.",
};

export default async function TeachQuizzesHubPage() {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const data = await getTeacherGlobalHubData(
    caller.id,
    caller.role === Role.SUPER_ADMIN
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quiz Creation & Assessment"
        subtitle="Select a course offering to create quizzes, monitor open windows, and review results"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Teaching Portal", href: "/teach" },
          { label: "Quizzes" },
        ]}
      />

      <TeacherGlobalHubView mode="quizzes" data={data} />
    </div>
  );
}
