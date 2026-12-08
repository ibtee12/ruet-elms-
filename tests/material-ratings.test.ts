import { describe, it, expect, vi, beforeEach } from "vitest";
import { Role } from "@prisma/client";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/auth/errors";

const {
  mockRequireRole,
  mockAssertEnrolled,
  mockRevalidatePath,
  mockMaterialFindUnique,
  mockMaterialRatingFindMany,
  mockMaterialRatingUpsert,
} = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockAssertEnrolled: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockMaterialFindUnique: vi.fn(),
  mockMaterialRatingFindMany: vi.fn(),
  mockMaterialRatingUpsert: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  requireRole: mockRequireRole,
}));

vi.mock("@/lib/auth/guards", () => ({
  assertEnrolled: mockAssertEnrolled,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    material: {
      findUnique: mockMaterialFindUnique,
    },
    materialRating: {
      findMany: mockMaterialRatingFindMany,
      upsert: mockMaterialRatingUpsert,
    },
  },
}));

import { materialRatingSchema } from "@/lib/validations/material-rating";
import {
  aggregateMaterialRatings,
  getMaterialRatingsMap,
  upsertMaterialRating,
} from "@/services/material-ratings";
import { rateMaterialAction } from "@/actions/material-ratings";

describe("T6: Learning Material Ratings & Helpful Votes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Zod Validation (1–5 Bounds)", () => {
    it("accepts integer ratings 1..5 and rejects 0, 6, and non-integers", () => {
      expect(
        materialRatingSchema.safeParse({
          materialId: "mat_1",
          rating: 1,
          isHelpful: false,
        }).success
      ).toBe(true);
      expect(
        materialRatingSchema.safeParse({
          materialId: "mat_1",
          rating: 5,
          isHelpful: true,
        }).success
      ).toBe(true);

      expect(
        materialRatingSchema.safeParse({
          materialId: "mat_1",
          rating: 0,
          isHelpful: false,
        }).success
      ).toBe(false);
      expect(
        materialRatingSchema.safeParse({
          materialId: "mat_1",
          rating: 6,
          isHelpful: true,
        }).success
      ).toBe(false);
      expect(
        materialRatingSchema.safeParse({
          materialId: "mat_1",
          rating: 3.5,
          isHelpful: false,
        }).success
      ).toBe(false);
    });
  });

  describe("Aggregation Math & Map Lookup", () => {
    it("computes null average when 0 ratings and rounds averages to 1 decimal", () => {
      expect(aggregateMaterialRatings([])).toEqual({
        averageRating: null,
        ratingCount: 0,
        helpfulCount: 0,
        myRating: null,
        myHelpful: false,
      });

      const summary = aggregateMaterialRatings(
        [
          { studentId: "stu_1", rating: 5, isHelpful: true },
          { studentId: "stu_2", rating: 4, isHelpful: true },
          { studentId: "stu_3", rating: 4, isHelpful: false },
        ],
        "stu_2"
      );

      expect(summary).toEqual({
        averageRating: 4.3,
        ratingCount: 3,
        helpfulCount: 2,
        myRating: 4,
        myHelpful: true,
      });
    });

    it("returns empty object without querying when materialIds is empty", async () => {
      const map = await getMaterialRatingsMap([]);
      expect(map).toEqual({});
      expect(mockMaterialRatingFindMany).not.toHaveBeenCalled();
    });

    it("groups ratings across multiple materials in a single query", async () => {
      mockMaterialRatingFindMany.mockResolvedValue([
        { materialId: "mat_1", studentId: "stu_1", rating: 5, isHelpful: true },
        { materialId: "mat_1", studentId: "stu_2", rating: 3, isHelpful: false },
      ]);

      const map = await getMaterialRatingsMap(["mat_1", "mat_2"], "stu_1");
      expect(map.mat_1).toEqual({
        averageRating: 4,
        ratingCount: 2,
        helpfulCount: 1,
        myRating: 5,
        myHelpful: true,
      });
      expect(map.mat_2).toEqual({
        averageRating: null,
        ratingCount: 0,
        helpfulCount: 0,
        myRating: null,
        myHelpful: false,
      });
    });
  });

  describe("Upsert Idempotency, Guards & Server Action", () => {
    it("rejects unpublished or missing material with NotFoundError", async () => {
      mockMaterialFindUnique.mockResolvedValueOnce({
        id: "mat_draft",
        published: false,
        module: { offeringId: "off_1" },
      });

      await expect(
        upsertMaterialRating("mat_draft", "stu_1", {
          rating: 5,
          isHelpful: true,
        })
      ).rejects.toThrow(NotFoundError);
      expect(mockAssertEnrolled).not.toHaveBeenCalled();
    });

    it("enforces active enrollment guard via assertEnrolled", async () => {
      mockMaterialFindUnique.mockResolvedValueOnce({
        id: "mat_1",
        published: true,
        module: { offeringId: "off_1" },
      });
      mockAssertEnrolled.mockRejectedValueOnce(
        new ForbiddenError("You do not have an active enrollment.")
      );

      await expect(
        upsertMaterialRating("mat_1", "stu_outsider", {
          rating: 4,
          isHelpful: false,
        })
      ).rejects.toThrow(ForbiddenError);
      expect(mockMaterialRatingUpsert).not.toHaveBeenCalled();
    });

    it("upserts idempotently via materialId_studentId and revalidates student & teacher paths", async () => {
      mockRequireRole.mockResolvedValue({
        id: "stu_1",
        role: Role.STUDENT,
      });
      mockMaterialFindUnique.mockResolvedValue({
        id: "mat_1",
        published: true,
        module: { offeringId: "off_1" },
      });
      mockAssertEnrolled.mockResolvedValue({ id: "enr_1" });
      mockMaterialRatingFindMany.mockResolvedValue([
        { studentId: "stu_1", rating: 5, isHelpful: true },
      ]);

      const res = await rateMaterialAction({
        materialId: "mat_1",
        rating: 5,
        isHelpful: true,
      });

      expect(mockRequireRole).toHaveBeenCalledWith(
        Role.STUDENT,
        Role.SUPER_ADMIN
      );
      expect(mockMaterialRatingUpsert).toHaveBeenCalledWith({
        where: {
          materialId_studentId: {
            materialId: "mat_1",
            studentId: "stu_1",
          },
        },
        update: { rating: 5, isHelpful: true },
        create: {
          materialId: "mat_1",
          studentId: "stu_1",
          rating: 5,
          isHelpful: true,
        },
      });
      expect(res).toEqual({
        success: true,
        summary: {
          averageRating: 5,
          ratingCount: 1,
          helpfulCount: 1,
          myRating: 5,
          myHelpful: true,
        },
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/courses/off_1/materials");
      expect(mockRevalidatePath).toHaveBeenCalledWith("/teach/off_1/materials");
    });

    it("rejects out-of-range rating in rateMaterialAction with ValidationError", async () => {
      mockRequireRole.mockResolvedValue({
        id: "stu_1",
        role: Role.STUDENT,
      });

      await expect(
        rateMaterialAction({ materialId: "mat_1", rating: 6, isHelpful: false })
      ).rejects.toThrow(ValidationError);
      expect(mockMaterialRatingUpsert).not.toHaveBeenCalled();
    });
  });
});
