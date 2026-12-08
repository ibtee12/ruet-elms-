import { NextRequest } from "next/server";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { assertCanViewOffering } from "@/lib/auth/guards";
import { formatAuthError, NotFoundError } from "@/lib/auth/errors";
import { prisma } from "@/lib/prisma";
import { formatDhaka } from "@/lib/datetime";
import { formatSeries, formatYearSemester } from "@/lib/academic-format";
import {
  getStudentGradebookData,
  getTeacherGradebookData,
} from "@/services/gradebook";
import {
  buildPdfReport,
  createPdfDownloadResponse,
} from "@/lib/pdf-export";

const STATUS_LABELS: Record<string, string> = {
  not_submitted: "Not Submitted",
  submitted: "Submitted",
  submitted_late: "Late Submission",
  graded: "Graded",
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ offeringId: string }> }
) {
  try {
    const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
    const { offeringId } = await params;

    const requestedStudentId =
      req.nextUrl.searchParams.get("studentId")?.trim() || null;

    if (caller.role === Role.STUDENT || requestedStudentId) {
      const targetStudentId =
        caller.role === Role.STUDENT ? caller.id : requestedStudentId!;

      const [data, studentUser] = await Promise.all([
        getStudentGradebookData(offeringId, targetStudentId),
        prisma.user.findUnique({
          where: { id: targetStudentId },
          select: {
            name: true,
            studentProfile: {
              select: { studentId: true, batch: true, level: true, term: true },
            },
          },
        }),
      ]);

      if (!studentUser) {
        throw new NotFoundError("Student account not found.");
      }

      const metadata: Array<{ label: string; value: string }> = [
        {
          label: "Course",
          value: `${data.courseCode} - ${data.courseTitle}`,
        },
        {
          label: "Term / Year",
          value: `${data.term} ${data.academicYear}`,
        },
        {
          label: "Student",
          value: studentUser.studentProfile
            ? `${studentUser.name} (${studentUser.studentProfile.studentId})`
            : studentUser.name,
        },
        {
          label: "Total Score",
          value: `${data.totalFinalMarks} / ${data.totalMaxMarks} (${
            data.percentage !== null ? `${data.percentage}%` : "N/A"
          })`,
        },
      ];

      if (studentUser.studentProfile) {
        metadata.push(
          {
            label: "Series",
            value: formatSeries(studentUser.studentProfile.batch),
          },
          {
            label: "Year & Semester",
            value: formatYearSemester(
              studentUser.studentProfile.level,
              studentUser.studentProfile.term
            ),
          }
        );
      }

      if (
        data.showClassAverageToStudents &&
        data.classAveragePercentage !== null
      ) {
        metadata.push({
          label: "Class Average",
          value: `${data.classAveragePercentage}%`,
        });
      }

      const rows = data.assignments.map((item) => {
        const statusLabel = STATUS_LABELS[item.status] ?? item.status;
        const marksLabel =
          item.finalMarks !== null
            ? item.lateDeduction > 0
              ? `${item.finalMarks} (-${item.lateDeduction})`
              : `${item.finalMarks}`
            : item.status === "not_submitted" && data.treatMissingAsZero
              ? "0 (Missing)"
              : "-";

        return [
          item.assignmentTitle,
          item.type === "QUIZ" ? "Quiz" : "Assignment",
          formatDhaka(item.deadline, "short"),
          statusLabel,
          marksLabel,
          String(item.maxMarks),
        ];
      });

      const pdfBytes = await buildPdfReport({
        title: `${data.courseCode} - Academic Grade Report`,
        subtitle: `${data.courseTitle} (${data.term} ${data.academicYear})`,
        metadata,
        columns: [
          { header: "Assessment", width: 170 },
          { header: "Type", width: 65 },
          { header: "Deadline (Dhaka)", width: 100 },
          { header: "Status", width: 85 },
          { header: "Final Marks", width: 60 },
          { header: "Max", width: 35 },
        ],
        rows,
        footerNote: `RUET ELMS - Student Grade Transcript (${data.courseCode})`,
      });

      const studentTag = studentUser.studentProfile?.studentId ?? "Student";
      return createPdfDownloadResponse(
        pdfBytes,
        `${data.courseCode}_Grades_${studentTag}_${data.academicYear}.pdf`
      );
    }

    // SUPER_ADMIN course-wide gradebook summary PDF
    await assertCanViewOffering(caller, offeringId);
    const gradebook = await getTeacherGradebookData(offeringId, {
      id: caller.id,
      role: caller.role,
    });

    const rows = gradebook.students.map((s) => [
      s.roll ?? "N/A",
      s.name,
      s.sectionName,
      String(s.totalFinalMarks),
      String(s.totalMaxMarks),
      s.percentage !== null ? `${s.percentage}%` : "-",
    ]);

    const pdfBytes = await buildPdfReport({
      title: `${gradebook.courseCode} - Course Gradebook Summary`,
      subtitle: `${gradebook.courseTitle} (${gradebook.term} ${gradebook.academicYear})`,
      metadata: [
        {
          label: "Course",
          value: `${gradebook.courseCode} - ${gradebook.courseTitle}`,
        },
        {
          label: "Term / Year",
          value: `${gradebook.term} ${gradebook.academicYear}`,
        },
        {
          label: "Students",
          value: String(gradebook.students.length),
        },
        {
          label: "Class Average",
          value:
            gradebook.classAveragePercentage !== null
              ? `${gradebook.classAveragePercentage}%`
              : "N/A",
        },
      ],
      columns: [
        { header: "Roll", width: 75 },
        { header: "Student Name", width: 175 },
        { header: "Section", width: 65 },
        { header: "Earned", width: 65 },
        { header: "Max", width: 65 },
        { header: "Score %", width: 70 },
      ],
      rows,
      footerNote: `RUET ELMS - Gradebook Summary (${gradebook.courseCode})`,
    });

    return createPdfDownloadResponse(
      pdfBytes,
      `${gradebook.courseCode}_Gradebook_${gradebook.academicYear}_${gradebook.term}.pdf`
    );
  } catch (error) {
    const formatted = formatAuthError(error);
    return new Response(formatted.message, { status: formatted.statusCode });
  }
}
