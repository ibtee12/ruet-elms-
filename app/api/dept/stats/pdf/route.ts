import { NextRequest } from "next/server";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { assertDeptAccess } from "@/lib/auth/guards";
import { formatAuthError, NotFoundError } from "@/lib/auth/errors";
import { prisma } from "@/lib/prisma";
import { getDeptAnalyticsSummary } from "@/services/teacher-analytics";
import {
  buildPdfReport,
  createPdfDownloadResponse,
} from "@/lib/pdf-export";

export async function GET(req: NextRequest) {
  try {
    const caller = await requireRole(Role.DEPT_ADMIN, Role.SUPER_ADMIN);
    let departmentId =
      req.nextUrl.searchParams.get("departmentId")?.trim() || null;

    if (!departmentId) {
      if (caller.role === Role.DEPT_ADMIN) {
        const profile = await prisma.teacherProfile.findUnique({
          where: { userId: caller.id },
          select: { departmentId: true },
        });
        departmentId = profile?.departmentId ?? null;
      } else {
        const firstDept = await prisma.department.findFirst({
          select: { id: true },
          orderBy: { code: "asc" },
        });
        departmentId = firstDept?.id ?? null;
      }
    }

    if (!departmentId) {
      throw new NotFoundError(
        "No department found or assigned to this administrator account."
      );
    }

    await assertDeptAccess(caller.id, departmentId);
    const data = await getDeptAnalyticsSummary(departmentId, caller);

    const metadata = [
      {
        label: "Department",
        value: `${data.departmentCode} - ${data.departmentName}`,
      },
      {
        label: "Active Courses",
        value: String(data.totalCourses),
      },
      {
        label: "Total Enrollments",
        value: String(data.totalStudents),
      },
      {
        label: "Overall Progress",
        value: `${data.overallAverageProgress}%`,
      },
      {
        label: "High Attention",
        value: String(data.totalHighRisk),
      },
      {
        label: "Inactive (7+ Days)",
        value: String(data.totalInactive),
      },
    ];

    const rows = data.courses.map((course) => [
      `${course.courseCode} - ${course.courseTitle}`,
      `${course.term} ${course.academicYear}`,
      String(course.enrolledStudents),
      `${course.averageProgress}%`,
      String(course.highRiskCount),
      String(course.mediumRiskCount),
      String(course.inactiveCount),
    ]);

    const pdfBytes = await buildPdfReport({
      title: `Department Analytics Report - ${data.departmentCode}`,
      subtitle: `Department of ${data.departmentName} (Aggregate Course Performance)`,
      metadata,
      columns: [
        { header: "Course", width: 185 },
        { header: "Term / Year", width: 75 },
        { header: "Enrolled", width: 52 },
        { header: "Avg Prog", width: 52 },
        { header: "High Attn", width: 50 },
        { header: "Med Attn", width: 50 },
        { header: "Inactive", width: 51 },
      ],
      rows,
      footerNote: `RUET ELMS - Departmental Academic Summary (${data.departmentCode})`,
    });

    return createPdfDownloadResponse(
      pdfBytes,
      `${data.departmentCode}_Department_Analytics_Report.pdf`
    );
  } catch (error) {
    const formatted = formatAuthError(error);
    return new Response(formatted.message, { status: formatted.statusCode });
  }
}
