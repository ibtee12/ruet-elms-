import * as React from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getTeacherAttendanceData } from "@/services/attendance";
import { TeacherAttendanceManager } from "@/components/course/teacher-attendance-manager";

export default async function TeacherCourseAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ offeringId: string }>;
  searchParams: Promise<{ sectionId?: string }>;
}) {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const [{ offeringId }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);

  const data = await getTeacherAttendanceData(
    offeringId,
    caller,
    resolvedSearch.sectionId
  );

  return <TeacherAttendanceManager data={data} />;
}
