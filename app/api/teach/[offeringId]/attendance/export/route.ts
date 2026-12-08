import { NextRequest } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { Role } from "@prisma/client";
import { assertOfferingTeacher } from "@/lib/auth/guards";
import {
  generateAttendanceCsv,
  getTeacherAttendanceData,
} from "@/services/attendance";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ offeringId: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  const user = session.user as { id: string; role: Role };
  if (user.role !== Role.TEACHER && user.role !== Role.SUPER_ADMIN) {
    return new Response("Forbidden", { status: 403 });
  }

  const { offeringId } = await params;
  const sectionId = new URL(req.url).searchParams.get("sectionId") || undefined;

  try {
    if (user.role !== Role.SUPER_ADMIN) {
      await assertOfferingTeacher(user.id, offeringId, { allowTA: true });
    }

    const data = await getTeacherAttendanceData(offeringId, user, sectionId);
    const csvContent = generateAttendanceCsv(data);
    const bomCsv = "\uFEFF" + csvContent;

    const safeCourse = data.courseCode.replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeSection = (data.selectedSectionName || "Section").replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    );
    const safeFilename = `${safeCourse}_${safeSection}_Attendance_${data.academicYear}_${data.term}.csv`;

    return new Response(bomCsv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return new Response(
      err instanceof Error ? err.message : "Failed to export attendance CSV",
      { status: 403 }
    );
  }
}
