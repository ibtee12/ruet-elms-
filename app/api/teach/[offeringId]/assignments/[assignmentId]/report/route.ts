import { NextRequest } from "next/server";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { assertOfferingTeacher } from "@/lib/auth/guards";
import { formatAuthError } from "@/lib/auth/errors";
import { formatDhaka } from "@/lib/datetime";
import { getTeacherAssignmentSubmissionsData } from "@/services/grading";
import {
  buildPdfReport,
  createPdfDownloadResponse,
} from "@/lib/pdf-export";

const SUBMISSION_STATUS_LABELS: Record<string, string> = {
  not_submitted: "Not Submitted",
  submitted: "Submitted",
  submitted_late: "Submitted Late",
  graded: "Graded",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ offeringId: string; assignmentId: string }> }
) {
  try {
    const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
    const { offeringId, assignmentId } = await params;

    if (caller.role !== Role.SUPER_ADMIN) {
      await assertOfferingTeacher(caller.id, offeringId, { allowTA: true });
    }

    const data = await getTeacherAssignmentSubmissionsData(
      offeringId,
      assignmentId,
      { id: caller.id, role: caller.role }
    );

    const metadata = [
      {
        label: "Course",
        value: `${data.courseCode} - ${data.courseTitle}`,
      },
      {
        label: "Term / Year",
        value: `${data.term} ${data.academicYear}`,
      },
      {
        label: "Assignment",
        value: data.assignment.title,
      },
      {
        label: "Deadline",
        value: formatDhaka(data.assignment.deadline, "full"),
      },
      {
        label: "Submissions",
        value: `${data.stats.submittedCount}/${data.stats.totalEnrolled} Submitted (${data.stats.gradedCount} Graded, ${data.stats.lateCount} Late)`,
      },
      {
        label: "Marks / Average",
        value: `Max ${data.assignment.maxMarks} | Avg ${
          data.stats.avgScore !== null ? data.stats.avgScore : "N/A"
        }`,
      },
    ];

    const rows = data.rows.map((row) => [
      row.roll ?? "N/A",
      row.name,
      row.sectionName,
      SUBMISSION_STATUS_LABELS[row.status] ?? row.status,
      row.submittedAt ? formatDhaka(row.submittedAt, "short") : "-",
      row.finalMarks !== null
        ? `${row.finalMarks} / ${data.assignment.maxMarks}`
        : "-",
    ]);

    const pdfBytes = await buildPdfReport({
      title: `${data.courseCode} - Assignment Submission Report`,
      subtitle: `${data.assignment.title} (${data.term} ${data.academicYear})`,
      metadata,
      columns: [
        { header: "Roll", width: 70 },
        { header: "Student Name", width: 155 },
        { header: "Section", width: 55 },
        { header: "Status", width: 85 },
        { header: "Submitted (Dhaka)", width: 90 },
        { header: "Final Marks", width: 60 },
      ],
      rows,
      footerNote: `RUET ELMS - Assignment Report (${data.courseCode})`,
    });

    return createPdfDownloadResponse(
      pdfBytes,
      `${data.courseCode}_${data.assignment.title}_Report.pdf`
    );
  } catch (error) {
    const formatted = formatAuthError(error);
    return new Response(formatted.message, { status: formatted.statusCode });
  }
}
