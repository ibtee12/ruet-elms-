import { describe, it, expect, vi, beforeEach } from "vitest";
import { Role } from "@prisma/client";
import { ForbiddenError } from "@/lib/auth/errors";
import { parseProgressWeights } from "@/lib/analytics/progress";
import { parseRiskConfig } from "@/lib/analytics/risk";
import { parseReminderWindowString } from "@/services/reminders";

const {
  mockRequireRole,
  mockRevalidatePath,
  mockHeaders,
  mockSettingUpsert,
  mockSettingFindMany,
  mockAuditLogCreate,
  mockTransaction,
} = vi.hoisted(() => {
  const settingUpsert = vi.fn();
  const auditLogCreate = vi.fn();
  const tx = {
    setting: { upsert: settingUpsert },
    auditLog: { create: auditLogCreate },
  };
  return {
    mockRequireRole: vi.fn(),
    mockRevalidatePath: vi.fn(),
    mockHeaders: vi.fn(),
    mockSettingUpsert: settingUpsert,
    mockSettingFindMany: vi.fn(),
    mockAuditLogCreate: auditLogCreate,
    mockTransaction: vi.fn(async (cb: (txArg: typeof tx) => Promise<unknown>) =>
      cb(tx)
    ),
  };
});

vi.mock("@/lib/auth/session", () => ({
  requireRole: mockRequireRole,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: {
      findMany: mockSettingFindMany,
      upsert: mockSettingUpsert,
    },
    auditLog: {
      create: mockAuditLogCreate,
    },
    $transaction: mockTransaction,
  },
}));

import {
  DEFAULT_SYSTEM_SETTINGS,
  validateSettingValue,
} from "@/lib/validations/settings";
import { parseStoredSetting, getAllSystemSettings } from "@/services/settings";
import {
  updateSystemSettingAction,
  resetSystemSettingAction,
} from "@/actions/settings";

describe("T1: Global System Settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(new Headers({ "x-forwarded-for": "10.0.0.5" }));
  });

  describe("Zod Validation & Boundaries", () => {
    it("validates upload_limits within 1–200 MB", () => {
      expect(
        validateSettingValue("upload_limits", {
          maxMaterialSizeMb: 1,
          maxAssignmentSizeMb: 200,
        }).success
      ).toBe(true);

      expect(
        validateSettingValue("upload_limits", {
          maxMaterialSizeMb: 0,
          maxAssignmentSizeMb: 15,
        }).success
      ).toBe(false);

      expect(
        validateSettingValue("upload_limits", {
          maxMaterialSizeMb: 50,
          maxAssignmentSizeMb: 201,
        }).success
      ).toBe(false);
    });

    it("validates progress_weights and rejects zero-sum weights", () => {
      const valid = validateSettingValue("progress_weights", {
        lecture: 0.25,
        assignment: 0.35,
        quiz: 0.4,
      });
      expect(valid.success).toBe(true);

      const zeroSum = validateSettingValue("progress_weights", {
        lecture: 0,
        assignment: 0,
        quiz: 0,
      });
      expect(zeroSum.success).toBe(false);

      const outOfBounds = validateSettingValue("progress_weights", {
        lecture: 1.2,
        assignment: 0.3,
        quiz: 0.4,
      });
      expect(outOfBounds.success).toBe(false);
    });

    it("validates risk_thresholds boundaries", () => {
      expect(
        validateSettingValue("risk_thresholds", DEFAULT_SYSTEM_SETTINGS.risk_thresholds)
          .success
      ).toBe(true);

      expect(
        validateSettingValue("risk_thresholds", {
          ...DEFAULT_SYSTEM_SETTINGS.risk_thresholds,
          inactiveDaysThreshold: 0,
        }).success
      ).toBe(false);

      expect(
        validateSettingValue("risk_thresholds", {
          ...DEFAULT_SYSTEM_SETTINGS.risk_thresholds,
          lowQuizAverageThreshold: 105,
        }).success
      ).toBe(false);
    });

    it("validates and deduplicates reminder_windows", () => {
      const parsed = validateSettingValue("reminder_windows", {
        windows: ["7D", "6h", "6H", "30m"],
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toEqual({ windows: ["7d", "6h", "30m"] });
      }

      expect(
        validateSettingValue("reminder_windows", { windows: ["0h"] }).success
      ).toBe(false);
      expect(
        validateSettingValue("reminder_windows", { windows: ["2w"] }).success
      ).toBe(false);
      expect(
        validateSettingValue("reminder_windows", { windows: [] }).success
      ).toBe(false);
    });

    it("validates institution_profile including IANA timezone", () => {
      expect(
        validateSettingValue(
          "institution_profile",
          DEFAULT_SYSTEM_SETTINGS.institution_profile
        ).success
      ).toBe(true);

      expect(
        validateSettingValue("institution_profile", {
          ...DEFAULT_SYSTEM_SETTINGS.institution_profile,
          timezone: "Invalid/Not_A_Timezone",
        }).success
      ).toBe(false);
    });
  });

  describe("Runtime Consumer Compatibility & Legacy Normalization", () => {
    it("round-trips progress_weights cleanly through parseProgressWeights", () => {
      const res = validateSettingValue("progress_weights", {
        lecture: 0.2,
        assignment: 0.5,
        quiz: 0.3,
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(parseProgressWeights(res.data)).toEqual({
          lecture: 0.2,
          assignment: 0.5,
          quiz: 0.3,
        });
      }
    });

    it("round-trips risk_thresholds cleanly through parseRiskConfig", () => {
      const custom = {
        ...DEFAULT_SYSTEM_SETTINGS.risk_thresholds,
        lowQuizAverageThreshold: 45,
        inactiveDaysThreshold: 10,
      };
      const res = validateSettingValue("risk_thresholds", custom);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(parseRiskConfig(res.data)).toEqual(custom);
      }
    });

    it("parses all validated reminder_windows strings via parseReminderWindowString", () => {
      const res = validateSettingValue("reminder_windows", {
        windows: ["5d", "12h", "45m"],
      });
      expect(res.success).toBe(true);
      if (res.success) {
        for (const token of (res.data as { windows: string[] }).windows) {
          expect(parseReminderWindowString(token)).not.toBeNull();
        }
      }
    });

    it("normalizes legacy seeded progress_weights (materialsWeight) via parseStoredSetting", () => {
      const normalized = parseStoredSetting("progress_weights", {
        materialsWeight: 0.25,
        assignmentWeight: 0.35,
        quizWeight: 0.4,
      });
      expect(normalized).toEqual({
        lecture: 0.25,
        assignment: 0.35,
        quiz: 0.4,
      });
    });

    it("merges DB rows with defaults in getAllSystemSettings", async () => {
      const now = new Date("2026-12-08T10:00:00.000Z");
      mockSettingFindMany.mockResolvedValue([
        {
          key: "upload_limits",
          value: { maxMaterialSizeMb: 75, maxAssignmentSizeMb: 25 },
          updatedAt: now,
        },
      ]);

      const state = await getAllSystemSettings();
      expect(state.settings.upload_limits).toEqual({
        maxMaterialSizeMb: 75,
        maxAssignmentSizeMb: 25,
      });
      expect(state.updatedAt.upload_limits).toBe(now.toISOString());
      expect(state.settings.progress_weights).toEqual(
        DEFAULT_SYSTEM_SETTINGS.progress_weights
      );
      expect(state.updatedAt.progress_weights).toBeNull();
    });
  });

  describe("RBAC & Server Actions", () => {
    it("rejects non-SUPER_ADMIN callers on update and reset actions", async () => {
      mockRequireRole.mockRejectedValue(new ForbiddenError("Access denied."));

      await expect(
        updateSystemSettingAction("upload_limits", {
          maxMaterialSizeMb: 50,
          maxAssignmentSizeMb: 15,
        })
      ).rejects.toThrow(ForbiddenError);

      await expect(resetSystemSettingAction("upload_limits")).rejects.toThrow(
        ForbiddenError
      );
      expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("returns fieldErrors without writing DB when validation fails", async () => {
      mockRequireRole.mockResolvedValue({
        id: "admin_1",
        role: Role.SUPER_ADMIN,
      });

      const res = await updateSystemSettingAction("upload_limits", {
        maxMaterialSizeMb: 500,
        maxAssignmentSizeMb: 0,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.fieldErrors?.maxMaterialSizeMb).toBeDefined();
        expect(res.fieldErrors?.maxAssignmentSizeMb).toBeDefined();
      }
      expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("upserts Setting, writes AuditLog, and revalidates /admin/settings for SUPER_ADMIN", async () => {
      const savedDate = new Date("2026-12-08T12:00:00.000Z");
      mockRequireRole.mockResolvedValue({
        id: "super_admin_1",
        role: Role.SUPER_ADMIN,
      });
      mockSettingUpsert.mockResolvedValue({
        key: "upload_limits",
        value: { maxMaterialSizeMb: 80, maxAssignmentSizeMb: 20 },
        updatedAt: savedDate,
      });

      const res = await updateSystemSettingAction("upload_limits", {
        maxMaterialSizeMb: 80,
        maxAssignmentSizeMb: 20,
      });

      expect(mockRequireRole).toHaveBeenCalledWith(Role.SUPER_ADMIN);
      expect(res).toEqual({
        success: true,
        key: "upload_limits",
        value: { maxMaterialSizeMb: 80, maxAssignmentSizeMb: 20 },
        updatedAt: savedDate.toISOString(),
      });
      expect(mockSettingUpsert).toHaveBeenCalledWith({
        where: { key: "upload_limits" },
        update: { value: { maxMaterialSizeMb: 80, maxAssignmentSizeMb: 20 } },
        create: {
          key: "upload_limits",
          value: { maxMaterialSizeMb: 80, maxAssignmentSizeMb: 20 },
        },
      });
      expect(mockAuditLogCreate).toHaveBeenCalledWith({
        data: {
          userId: "super_admin_1",
          action: "SETTING_UPDATED",
          objectType: "Setting",
          objectId: "upload_limits",
          description: "Updated system setting 'upload_limits'.",
          ip: "10.0.0.5",
        },
      });
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/settings");
    });

    it("resets setting to runtime defaults and records AuditLog", async () => {
      const savedDate = new Date("2026-12-08T12:30:00.000Z");
      mockRequireRole.mockResolvedValue({
        id: "super_admin_1",
        role: Role.SUPER_ADMIN,
      });
      mockSettingUpsert.mockResolvedValue({
        key: "progress_weights",
        value: DEFAULT_SYSTEM_SETTINGS.progress_weights,
        updatedAt: savedDate,
      });

      const res = await resetSystemSettingAction("progress_weights");

      expect(res).toEqual({
        success: true,
        key: "progress_weights",
        value: DEFAULT_SYSTEM_SETTINGS.progress_weights,
        updatedAt: savedDate.toISOString(),
      });
      expect(mockAuditLogCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: "SETTING_UPDATED",
            objectType: "Setting",
            objectId: "progress_weights",
          }),
        })
      );
      expect(mockRevalidatePath).toHaveBeenCalledWith("/admin/settings");
    });
  });
});
