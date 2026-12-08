import * as React from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getStudentFeedbackStatus } from "@/services/feedback";
import { StudentFeedbackView } from "@/components/feedback/student-feedback-view";

export default async function StudentCourseFeedbackPage({
  params,
}: {
  params: Promise<{ offeringId: string }>;
}) {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const { offeringId } = await params;

  const data = await getStudentFeedbackStatus(offeringId, caller.id);

  return <StudentFeedbackView data={data} />;
}
