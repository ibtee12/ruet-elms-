import * as React from "react";
import { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth/session";
import {
  getCalendarData,
  getClassSchedulesManagementData,
  getDepartmentEventsManagementData,
} from "@/services/calendar";
import { AcademicCalendarView } from "@/components/calendar/academic-calendar-view";

export const metadata = {
  title: "Academic Calendar | RUET ELMS",
  description: "View synchronized course deadlines, quiz windows, and academic schedules in Asia/Dhaka.",
};

export default async function CalendarPage() {
  const user = await requireUser();
  const canManageDeptEvents =
    user.role === Role.DEPT_ADMIN || user.role === Role.SUPER_ADMIN;
  const canManageClassSchedules =
    user.role === Role.TEACHER ||
    user.role === Role.DEPT_ADMIN ||
    user.role === Role.SUPER_ADMIN;

  const [calendarData, deptManagementData, scheduleManagementData] =
    await Promise.all([
      getCalendarData(user.id, user.role),
      canManageDeptEvents
        ? getDepartmentEventsManagementData(user.id, user.role)
        : Promise.resolve({ departments: [], events: [] }),
      canManageClassSchedules
        ? getClassSchedulesManagementData(user.id, user.role)
        : Promise.resolve({ offerings: [], schedules: [] }),
    ]);

  return (
    <div className="space-y-6">
      <AcademicCalendarView
        events={calendarData.events}
        courses={calendarData.courses}
        userRole={user.role}
        manageableDepartments={deptManagementData.departments}
        departmentEvents={deptManagementData.events}
        manageableOfferings={scheduleManagementData.offerings}
        classSchedules={scheduleManagementData.schedules}
      />
    </div>
  );
}
