"use server";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { ValidationError } from "@/lib/auth/errors";
import {
  materialRatingSchema,
  MaterialRatingInput,
} from "@/lib/validations/material-rating";
import {
  MaterialRatingSummary,
  upsertMaterialRating,
} from "@/services/material-ratings";

export async function rateMaterialAction(
  input: MaterialRatingInput
): Promise<{ success: true; summary: MaterialRatingSummary }> {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const parsed = materialRatingSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid material rating input."
    );
  }

  const { materialId, rating, isHelpful } = parsed.data;
  const { offeringId, summary } = await upsertMaterialRating(
    materialId,
    caller.id,
    { rating, isHelpful }
  );

  revalidatePath(`/courses/${offeringId}/materials`);
  revalidatePath(`/teach/${offeringId}/materials`);

  return {
    success: true,
    summary,
  };
}
