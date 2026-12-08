import { z } from "zod";

export const materialRatingSchema = z.object({
  materialId: z.string().trim().min(1, "Material ID is required."),
  rating: z
    .number()
    .int("Rating must be a whole number.")
    .min(1, "Rating must be between 1 and 5.")
    .max(5, "Rating must be between 1 and 5."),
  isHelpful: z.boolean().default(false),
});

export type MaterialRatingInput = z.infer<typeof materialRatingSchema>;
