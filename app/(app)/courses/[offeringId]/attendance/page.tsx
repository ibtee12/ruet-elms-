import * as React from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getStudentAttendanceData } from "@/services/attendance";
import { StudentAttendanceView } from "@/components/course/student-attendance-view";

export default async function StudentCourseAttendancePage({
  params,
}: {
  params: Promise<{ offeringId: string }>;
}) {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const { offeringId } = await params;

  const data = await getStudentAttendanceData(offeringId, caller.id);

  return <StudentAttendanceView data={data} />;
}
