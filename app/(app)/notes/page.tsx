import * as React from "react";
import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getPersonalNotes } from "@/services/notes";
import { PageHeader } from "@/components/shared/page-header";
import { NotesWorkspaceView } from "@/components/notes/notes-workspace-view";

export const metadata: Metadata = {
  title: "Lecture Notes | RUET ELMS",
  description:
    "Organize personal study notes and link them to your enrolled courses and materials.",
};

export default async function PersonalNotesPage() {
  const caller = await requireUser();
  const data = await getPersonalNotes(caller.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lecture Notes Workspace"
        subtitle="Write private study notes or share summaries linked to your course materials"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Notes" },
        ]}
      />

      <NotesWorkspaceView mode="personal" data={data} />
    </div>
  );
}
