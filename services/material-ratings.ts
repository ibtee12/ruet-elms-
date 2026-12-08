import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/auth/errors";
import { assertEnrolled } from "@/lib/auth/guards";

export interface MaterialRatingSummary {
  averageRating: number | null;
  ratingCount: number;
  helpfulCount: number;
  myRating: number | null;
  myHelpful: boolean;
}

export function emptyMaterialRatingSummary(): MaterialRatingSummary {
  return {
    averageRating: null,
    ratingCount: 0,
    helpfulCount: 0,
    myRating: null,
    myHelpful: false,
  };
}

/**
 * Pure aggregation helper for a single material's rating rows.
 */
export function aggregateMaterialRatings(
  rows: Array<{ studentId: string; rating: number; isHelpful: boolean }>,
  viewerId?: string
): MaterialRatingSummary {
  if (rows.length === 0) {
    return emptyMaterialRatingSummary();
  }

  let ratingSum = 0;
  let helpfulCount = 0;
  let myRating: number | null = null;
  let myHelpful = false;

  for (const r of rows) {
    ratingSum += r.rating;
    if (r.isHelpful) helpfulCount++;
    if (viewerId && r.studentId === viewerId) {
      myRating = r.rating;
      myHelpful = r.isHelpful;
    }
  }

  const averageRating = Math.round((ratingSum / rows.length) * 10) / 10;

  return {
    averageRating,
    ratingCount: rows.length,
    helpfulCount,
    myRating,
    myHelpful,
  };
}

/**
 * Loads rating summaries for a list of material IDs in a single query.
 * Returns a plain Record keyed by materialId (serializable across RSC boundary).
 */
export async function getMaterialRatingsMap(
  materialIds: string[],
  viewerId?: string
): Promise<Record<string, MaterialRatingSummary>> {
  if (materialIds.length === 0) {
    return {};
  }

  const uniqueIds = Array.from(new Set(materialIds));
  const rows = await prisma.materialRating.findMany({
    where: { materialId: { in: uniqueIds } },
    select: {
      materialId: true,
      studentId: true,
      rating: true,
      isHelpful: true,
    },
  });

  const grouped = new Map<
    string,
    Array<{ studentId: string; rating: number; isHelpful: boolean }>
  >();

  for (const r of rows) {
    const list = grouped.get(r.materialId) ?? [];
    list.push({
      studentId: r.studentId,
      rating: r.rating,
      isHelpful: r.isHelpful,
    });
    grouped.set(r.materialId, list);
  }

  const result: Record<string, MaterialRatingSummary> = {};
  for (const id of uniqueIds) {
    result[id] = aggregateMaterialRatings(grouped.get(id) ?? [], viewerId);
  }

  return result;
}

/**
 * Upserts a student's rating & helpful vote for a published material in an active PUBLISHED offering.
 */
export async function upsertMaterialRating(
  materialId: string,
  studentId: string,
  input: { rating: number; isHelpful: boolean }
): Promise<{ offeringId: string; summary: MaterialRatingSummary }> {
  const material = await prisma.material.findUnique({
    where: { id: materialId },
    select: {
      id: true,
      published: true,
      module: {
        select: {
          offeringId: true,
        },
      },
    },
  });

  if (!material || !material.published) {
    throw new NotFoundError("Published material not found.");
  }

  const offeringId = material.module.offeringId;
  await assertEnrolled(studentId, offeringId);

  await prisma.materialRating.upsert({
    where: {
      materialId_studentId: {
        materialId: material.id,
        studentId,
      },
    },
    update: {
      rating: input.rating,
      isHelpful: input.isHelpful,
    },
    create: {
      materialId: material.id,
      studentId,
      rating: input.rating,
      isHelpful: input.isHelpful,
    },
  });

  const allForMaterial = await prisma.materialRating.findMany({
    where: { materialId: material.id },
    select: {
      studentId: true,
      rating: true,
      isHelpful: true,
    },
  });

  return {
    offeringId,
    summary: aggregateMaterialRatings(allForMaterial, studentId),
  };
}
