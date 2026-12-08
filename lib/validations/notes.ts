import { z } from "zod";

export const noteVisibilitySchema = z.enum(["PRIVATE", "COURSE_SHARED"]);

const lectureNoteFieldsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Note title is required.")
    .max(200, "Note title cannot exceed 200 characters."),
  content: z
    .string()
    .trim()
    .min(1, "Note content cannot be empty.")
    .max(20000, "Note content cannot exceed 20,000 characters."),
  visibility: noteVisibilitySchema.default("PRIVATE"),
  offeringId: z.string().trim().optional().nullable(),
  materialId: z.string().trim().optional().nullable(),
});

function validateCourseSharedOffering(
  data: z.infer<typeof lectureNoteFieldsSchema>,
  ctx: z.RefinementCtx
) {
  const hasOffering = Boolean(data.offeringId && data.offeringId.trim().length > 0);
  if (data.visibility === "COURSE_SHARED" && !hasOffering) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Shared class notes must be linked to a course offering.",
      path: ["offeringId"],
    });
  }
}

export const createLectureNoteSchema =
  lectureNoteFieldsSchema.superRefine(validateCourseSharedOffering);

export const updateLectureNoteSchema = lectureNoteFieldsSchema
  .extend({
    noteId: z.string().trim().min(1, "Note ID is required."),
  })
  .superRefine(validateCourseSharedOffering);

export const deleteLectureNoteSchema = z.object({
  noteId: z.string().trim().min(1, "Note ID is required."),
});

export type CreateLectureNoteInput = z.infer<typeof createLectureNoteSchema>;
export type UpdateLectureNoteInput = z.infer<typeof updateLectureNoteSchema>;
export type DeleteLectureNoteInput = z.infer<typeof deleteLectureNoteSchema>;
