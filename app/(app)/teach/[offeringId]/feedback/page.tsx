import * as React from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getTeacherFeedbackSummary } from "@/services/feedback";
import { TeacherFeedbackView } from "@/components/feedback/teacher-feedback-view";

export default async function TeacherCourseFeedbackPage({
  params,
}: {
  params: Promise<{ offeringId: string }>;
}) {
  const caller = await requireRole(
    Role.TEACHER,
    Role.DEPT_ADMIN,
    Role.SUPER_ADMIN
  );
  const { offeringId } = await params;

  const data = await getTeacherFeedbackSummary(offeringId, {
    id: caller.id,
    role: caller.role,
  });

  return <TeacherFeedbackView data={data} />;
}
