import { z } from "zod";

const ratingSchema = z
  .number()
  .int("Rating must be a whole number.")
  .min(1, "Rating must be between 1 and 5.")
  .max(5, "Rating must be between 1 and 5.");

export const saveFeedbackFormSchema = z.object({
  offeringId: z.string().trim().min(1, "Offering ID is required."),
  title: z
    .string()
    .trim()
    .min(3, "Form title must be at least 3 characters.")
    .max(150, "Form title cannot exceed 150 characters."),
  description: z
    .string()
    .trim()
    .max(1000, "Description cannot exceed 1000 characters.")
    .optional(),
  minResponsesToShowComments: z.coerce
    .number()
    .int("Minimum response threshold must be a whole number.")
    .min(1, "Minimum response threshold must be at least 1.")
    .max(20, "Minimum response threshold cannot exceed 20.")
    .default(3),
});

export const toggleFeedbackFormSchema = z.object({
  offeringId: z.string().trim().min(1, "Offering ID is required."),
  isOpen: z.boolean(),
});

export const submitCourseFeedbackSchema = z.object({
  offeringId: z.string().trim().min(1, "Offering ID is required."),
  overallRating: ratingSchema,
  contentRating: ratingSchema,
  teachingRating: ratingSchema,
  workloadRating: ratingSchema,
  comment: z
    .string()
    .trim()
    .max(2000, "Comment cannot exceed 2000 characters.")
    .optional(),
});

export type SaveFeedbackFormInput = z.infer<typeof saveFeedbackFormSchema>;
export type ToggleFeedbackFormInput = z.infer<typeof toggleFeedbackFormSchema>;
export type SubmitCourseFeedbackInput = z.infer<
  typeof submitCourseFeedbackSchema
>;
