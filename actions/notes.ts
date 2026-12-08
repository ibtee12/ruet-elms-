"use server";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { canViewOffering } from "@/lib/auth/guards";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/auth/errors";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  createLectureNoteSchema,
  updateLectureNoteSchema,
  deleteLectureNoteSchema,
  CreateLectureNoteInput,
  UpdateLectureNoteInput,
  DeleteLectureNoteInput,
} from "@/lib/validations/notes";

function normalizeNullableId(val: string | null | undefined): string | null {
  const trimmed = val?.trim();
  return trimmed ? trimmed : null;
}

function revalidateNotePaths(offeringIds: Array<string | null | undefined>) {
  revalidatePath("/notes");
  for (const id of new Set(offeringIds)) {
    if (id) {
      revalidatePath(`/courses/${id}/notes`);
    }
  }
}

async function resolveValidatedLinks(
  caller: { id: string; role: Role },
  rawOfferingId: string | null | undefined,
  rawMaterialId: string | null | undefined
): Promise<{ offeringId: string | null; materialId: string | null }> {
  let offeringId = normalizeNullableId(rawOfferingId);
  const materialId = normalizeNullableId(rawMaterialId);

  if (offeringId) {
    const allowed = await canViewOffering(caller, offeringId);
    if (!allowed) {
      throw new ForbiddenError(
        "You do not have access to link a note to this course offering."
      );
    }
  }

  if (materialId) {
    const material = await prisma.material.findUnique({
      where: { id: materialId },
      select: {
        id: true,
        published: true,
        module: { select: { offeringId: true } },
      },
    });

    if (!material || (caller.role === Role.STUDENT && !material.published)) {
      throw new NotFoundError("Linked material not found.");
    }

    const materialOfferingId = material.module.offeringId;
    if (offeringId && offeringId !== materialOfferingId) {
      throw new ValidationError(
        "Selected material does not belong to the selected course offering."
      );
    }

    if (!offeringId) {
      const allowed = await canViewOffering(caller, materialOfferingId);
      if (!allowed) {
        throw new ForbiddenError(
          "You do not have access to link a note to this material."
        );
      }
      offeringId = materialOfferingId;
    }
  }

  return { offeringId, materialId };
}

export async function createLectureNoteAction(input: CreateLectureNoteInput) {
  const caller = await requireUser();
  const parsed = createLectureNoteSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid lecture note input."
    );
  }

  const { title, content, visibility } = parsed.data;
  const { offeringId, materialId } = await resolveValidatedLinks(
    { id: caller.id, role: caller.role },
    parsed.data.offeringId,
    parsed.data.materialId
  );

  const sanitizedContent = sanitizeHtml(content);
  if (!sanitizedContent) {
    throw new ValidationError(
      "Note content must contain valid text after sanitization."
    );
  }

  const created = await prisma.lectureNote.create({
    data: {
      authorId: caller.id,
      offeringId,
      materialId,
      title,
      content: sanitizedContent,
      visibility,
    },
  });

  revalidateNotePaths([offeringId]);

  return {
    success: true,
    noteId: created.id,
  };
}

export async function updateLectureNoteAction(input: UpdateLectureNoteInput) {
  const caller = await requireUser();
  const parsed = updateLectureNoteSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid lecture note update."
    );
  }

  const existing = await prisma.lectureNote.findUnique({
    where: { id: parsed.data.noteId },
    select: { id: true, authorId: true, offeringId: true },
  });

  if (!existing) {
    throw new NotFoundError("Lecture note not found.");
  }

  if (existing.authorId !== caller.id) {
    throw new ForbiddenError("You can only edit your own lecture notes.");
  }

  const { offeringId, materialId } = await resolveValidatedLinks(
    { id: caller.id, role: caller.role },
    parsed.data.offeringId,
    parsed.data.materialId
  );

  const sanitizedContent = sanitizeHtml(parsed.data.content);
  if (!sanitizedContent) {
    throw new ValidationError(
      "Note content must contain valid text after sanitization."
    );
  }

  await prisma.lectureNote.update({
    where: { id: existing.id },
    data: {
      title: parsed.data.title,
      content: sanitizedContent,
      visibility: parsed.data.visibility,
      offeringId,
      materialId,
    },
  });

  revalidateNotePaths([existing.offeringId, offeringId]);

  return { success: true };
}

export async function deleteLectureNoteAction(input: DeleteLectureNoteInput) {
  const caller = await requireUser();
  const parsed = deleteLectureNoteSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid note delete request."
    );
  }

  const existing = await prisma.lectureNote.findUnique({
    where: { id: parsed.data.noteId },
    select: { id: true, authorId: true, offeringId: true },
  });

  if (!existing) {
    throw new NotFoundError("Lecture note not found.");
  }

  if (existing.authorId !== caller.id) {
    throw new ForbiddenError("You can only delete your own lecture notes.");
  }

  await prisma.lectureNote.delete({
    where: { id: existing.id },
  });

  revalidateNotePaths([existing.offeringId]);

  return { success: true };
}
