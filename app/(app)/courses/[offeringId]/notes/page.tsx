import * as React from "react";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getOfferingNotes } from "@/services/notes";
import { NotesWorkspaceView } from "@/components/notes/notes-workspace-view";

export default async function StudentCourseNotesPage({
  params,
}: {
  params: Promise<{ offeringId: string }>;
}) {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const { offeringId } = await params;

  const data = await getOfferingNotes(offeringId, {
    id: caller.id,
    role: caller.role,
  });

  return <NotesWorkspaceView mode="course" data={data} />;
}
