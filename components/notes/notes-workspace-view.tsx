"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { NoteVisibility } from "@prisma/client";
import { toast } from "sonner";
import {
  NotebookPen,
  Plus,
  Search,
  Lock,
  Users,
  FileText,
  Edit2,
  Trash2,
  X,
} from "lucide-react";
import { LectureNoteItem, NotesWorkspaceData } from "@/services/notes";
import {
  createLectureNoteAction,
  updateLectureNoteAction,
  deleteLectureNoteAction,
} from "@/actions/notes";
import { SafeHtml } from "@/lib/sanitize";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface NotesWorkspaceViewProps {
  mode: "personal" | "course";
  data: NotesWorkspaceData;
}

type NoteFilter = "ALL" | "MINE" | "SHARED";

export function NotesWorkspaceView({ mode, data }: NotesWorkspaceViewProps) {
  const router = useRouter();

  const [searchQuery, setSearchQuery] = React.useState("");
  const [filter, setFilter] = React.useState<NoteFilter>("ALL");

  // Modal / Form state
  const [isEditorOpen, setIsEditorOpen] = React.useState(false);
  const [editingNoteId, setEditingNoteId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [visibility, setVisibility] =
    React.useState<NoteVisibility>("PRIVATE");
  const [selectedOfferingId, setSelectedOfferingId] = React.useState<string>(
    data.scopedOfferingId ?? ""
  );
  const [selectedMaterialId, setSelectedMaterialId] = React.useState<string>("");
  const [isSaving, setIsSaving] = React.useState(false);

  const [deleteTargetId, setDeleteTargetId] = React.useState<string | null>(
    null
  );
  const [isDeleting, setIsDeleting] = React.useState(false);

  const availableMaterials = React.useMemo(() => {
    if (!selectedOfferingId) return data.materials;
    return data.materials.filter((m) => m.offeringId === selectedOfferingId);
  }, [data.materials, selectedOfferingId]);

  const filteredNotes = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.notes.filter((note) => {
      if (mode === "course") {
        if (filter === "MINE" && !note.isMine) return false;
        if (filter === "SHARED" && note.visibility !== "COURSE_SHARED") {
          return false;
        }
      } else {
        if (filter === "MINE" && note.visibility !== "PRIVATE") return false;
        if (filter === "SHARED" && note.visibility !== "COURSE_SHARED") {
          return false;
        }
      }

      if (q) {
        const plainContent = note.content.replace(/<[^>]+>/g, " ").toLowerCase();
        const matches =
          note.title.toLowerCase().includes(q) ||
          plainContent.includes(q) ||
          (note.courseCode?.toLowerCase().includes(q) ?? false) ||
          (note.materialTitle?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      return true;
    });
  }, [data.notes, filter, mode, searchQuery]);

  const openCreateForm = () => {
    setEditingNoteId(null);
    setTitle("");
    setContent("");
    setVisibility("PRIVATE");
    setSelectedOfferingId(data.scopedOfferingId ?? "");
    setSelectedMaterialId("");
    setIsEditorOpen(true);
  };

  const openEditForm = (note: LectureNoteItem) => {
    setEditingNoteId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setVisibility(note.visibility);
    setSelectedOfferingId(note.offeringId ?? data.scopedOfferingId ?? "");
    setSelectedMaterialId(note.materialId ?? "");
    setIsEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const offeringIdPayload =
        (data.scopedOfferingId ?? selectedOfferingId) || null;
      const materialIdPayload = selectedMaterialId || null;

      if (editingNoteId) {
        await updateLectureNoteAction({
          noteId: editingNoteId,
          title,
          content,
          visibility,
          offeringId: offeringIdPayload,
          materialId: materialIdPayload,
        });
        toast.success("Note updated.");
      } else {
        await createLectureNoteAction({
          title,
          content,
          visibility,
          offeringId: offeringIdPayload,
          materialId: materialIdPayload,
        });
        toast.success("Note saved.");
      }

      setIsEditorOpen(false);
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save lecture note."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      await deleteLectureNoteAction({ noteId: deleteTargetId });
      toast.success("Note deleted.");
      setDeleteTargetId(null);
      router.refresh();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete note."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={cn(
              "px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors",
              filter === "ALL"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-surface border border-border text-muted hover:text-foreground"
            )}
          >
            All Notes ({data.notes.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("MINE")}
            className={cn(
              "px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors",
              filter === "MINE"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-surface border border-border text-muted hover:text-foreground"
            )}
          >
            {mode === "course" ? "My Notes" : "Private Only"}
          </button>
          <button
            type="button"
            onClick={() => setFilter("SHARED")}
            className={cn(
              "px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors",
              filter === "SHARED"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-surface border border-border text-muted hover:text-foreground"
            )}
          >
            Shared with Class
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search lecture notes"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-surface text-xs text-foreground placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <Button type="button" size="sm" onClick={openCreateForm}>
            <Plus className="w-4 h-4" />
            <span>New Note</span>
          </Button>
        </div>
      </div>

      {/* Create / Edit Note Form */}
      {isEditorOpen && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-primary/30 bg-surface p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h2 className="text-base font-bold text-foreground">
              {editingNoteId ? "Edit Lecture Note" : "Create Lecture Note"}
            </h2>
            <button
              type="button"
              onClick={() => setIsEditorOpen(false)}
              aria-label="Close note editor"
              className="p-1 rounded-lg text-muted hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <Input
            type="text"
            required
            maxLength={200}
            label="Note Title"
            placeholder="e.g. Week 3 — Normalization & BCNF Summary"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {mode === "personal" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="note-offering"
                  className="block text-sm font-medium text-foreground"
                >
                  Course (Optional)
                </label>
                <select
                  id="note-offering"
                  value={selectedOfferingId}
                  onChange={(e) => {
                    setSelectedOfferingId(e.target.value);
                    setSelectedMaterialId("");
                  }}
                  className="w-full rounded-[10px] border border-border bg-surface px-3 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Personal (No Course)</option>
                  {data.courses.map((c) => (
                    <option key={c.offeringId} value={c.offeringId}>
                      {c.courseCode} — {c.courseTitle}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="note-material"
                className="block text-sm font-medium text-foreground"
              >
                Linked Material (Optional)
              </label>
              <select
                id="note-material"
                value={selectedMaterialId}
                onChange={(e) => setSelectedMaterialId(e.target.value)}
                className="w-full rounded-[10px] border border-border bg-surface px-3 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">None</option>
                {availableMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="note-visibility"
                className="block text-sm font-medium text-foreground"
              >
                Visibility
              </label>
              <select
                id="note-visibility"
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as NoteVisibility)
                }
                className="w-full rounded-[10px] border border-border bg-surface px-3 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="PRIVATE">Private (Only Me)</option>
                <option
                  value="COURSE_SHARED"
                  disabled={!data.scopedOfferingId && !selectedOfferingId}
                >
                  Shared with Class
                </option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="note-content"
              className="block text-sm font-medium text-foreground"
            >
              Notes <span className="text-danger">*</span>
            </label>
            <textarea
              id="note-content"
              required
              rows={6}
              maxLength={20000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your study notes, key formulas, or lecture takeaways..."
              className="w-full rounded-[10px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsEditorOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" isLoading={isSaving}>
              {editingNoteId ? "Save Changes" : "Create Note"}
            </Button>
          </div>
        </form>
      )}

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="No Lecture Notes Found"
          description={
            data.notes.length === 0
              ? "Create personal study notes linked to course materials or share helpful summaries with your classmates."
              : "No notes matched your current filter or search query."
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNotes.map((note) => (
            <article
              key={note.id}
              className="rounded-2xl border border-border bg-surface p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold",
                        note.visibility === "PRIVATE"
                          ? "bg-surface-muted text-muted border-border"
                          : "bg-primary/10 text-primary border-primary/20"
                      )}
                    >
                      {note.visibility === "PRIVATE" ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Users className="w-3 h-3" />
                      )}
                      <span>
                        {note.visibility === "PRIVATE"
                          ? "Private"
                          : "Shared with Class"}
                      </span>
                    </span>

                    {note.courseCode && (
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                        {note.courseCode}
                      </span>
                    )}

                    {note.materialTitle && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted bg-surface-muted px-2 py-0.5 rounded">
                        <FileText className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[160px]">
                          {note.materialTitle}
                        </span>
                      </span>
                    )}
                  </div>

                  {note.isMine && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(note)}
                        aria-label={`Edit note ${note.title}`}
                        className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-muted transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(note.id)}
                        aria-label={`Delete note ${note.title}`}
                        className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <h3 className="text-base font-bold text-foreground">
                  {note.title}
                </h3>

                <SafeHtml
                  html={note.content}
                  className="text-xs sm:text-sm text-muted whitespace-pre-wrap leading-relaxed line-clamp-6"
                />
              </div>

              <div className="pt-3 border-t border-border/70 flex items-center justify-between text-[11px] text-muted">
                <span>
                  {note.isMine ? "By you" : `Shared by ${note.authorName}`}
                </span>
                <span>Updated {formatDhaka(note.updatedAt)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetId(null);
        }}
        title="Delete Lecture Note?"
        description="This action permanently deletes your note and cannot be undone."
        confirmLabel="Delete Note"
        isDestructive={true}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
