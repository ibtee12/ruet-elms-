import * as React from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { assertRosterAccess } from "@/lib/auth/guards";
import { getRosterAction } from "@/actions/enrollment";
import { OfferingRosterManager } from "@/components/enrollment/offering-roster-manager";
import { AlertTriangle } from "lucide-react";

export default async function TeacherCourseStudentsPage({
  params,
}: {
  params: Promise<{ offeringId: string }>;
}) {
  const caller = await requireRole(Role.TEACHER, Role.SUPER_ADMIN);
  const { offeringId } = await params;

  const [access, roster] = await Promise.all([
    assertRosterAccess(caller, offeringId),
    getRosterAction(offeringId),
  ]);

  return (
    <div className="space-y-6">
      {access.status === "ARCHIVED" && (
        <div className="p-4 rounded-xl border border-warning/30 bg-warning/10 text-foreground flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-warning shrink-0" />
          <div className="text-xs">
            <span className="font-bold block">Course Offering Archived</span>
            <span>
              This offering is archived. Enrollment modifications are permanently locked.
            </span>
          </div>
        </div>
      )}

      {!access.canManage && access.status !== "ARCHIVED" && (
        <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 text-foreground text-xs flex items-center gap-2.5">
          <span className="font-semibold text-primary">Teaching Assistant Access:</span>
          <span className="text-muted">
            You have read-only access to the student roster. Only course instructors may modify enrollments.
          </span>
        </div>
      )}

      <OfferingRosterManager
        offeringId={offeringId}
        initialData={roster}
        canManage={roster.canManage}
      />
    </div>
  );
}
