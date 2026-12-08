import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseProgressWeights } from "@/lib/analytics/progress";
import { parseRiskConfig } from "@/lib/analytics/risk";
import { parseReminderWindowString } from "@/services/reminders";
import {
  DEFAULT_SYSTEM_SETTINGS,
  SYSTEM_SETTING_KEYS,
  SystemSettingKey,
  SystemSettingsMap,
  uploadLimitsSchema,
  institutionProfileSchema,
} from "@/lib/validations/settings";

export interface SystemSettingsState {
  settings: SystemSettingsMap;
  updatedAt: Record<SystemSettingKey, string | null>;
}

/**
 * Normalizes a stored JSON setting row onto the active runtime schema and defaults.
 * Safely handles legacy seed aliases (e.g., `materialsWeight` -> `lecture`).
 */
export function parseStoredSetting<K extends SystemSettingKey>(
  key: K,
  raw: unknown
): SystemSettingsMap[K] {
  const defaults = DEFAULT_SYSTEM_SETTINGS[key];

  if (!raw || typeof raw !== "object") {
    return structuredClone(defaults);
  }

  const obj = raw as Record<string, unknown>;

  switch (key) {
    case "upload_limits": {
      const merged = {
        maxMaterialSizeMb: obj.maxMaterialSizeMb ?? DEFAULT_SYSTEM_SETTINGS.upload_limits.maxMaterialSizeMb,
        maxAssignmentSizeMb: obj.maxAssignmentSizeMb ?? DEFAULT_SYSTEM_SETTINGS.upload_limits.maxAssignmentSizeMb,
      };
      const parsed = uploadLimitsSchema.safeParse(merged);
      return (parsed.success ? parsed.data : structuredClone(defaults)) as SystemSettingsMap[K];
    }
    case "progress_weights": {
      const normalized = parseProgressWeights(raw);
      return {
        lecture: normalized.lecture,
        assignment: normalized.assignment,
        quiz: normalized.quiz,
      } as SystemSettingsMap[K];
    }
    case "risk_thresholds": {
      return parseRiskConfig(raw) as SystemSettingsMap[K];
    }
    case "reminder_windows": {
      if (Array.isArray(obj.windows)) {
        const valid = obj.windows
          .map((item) => (typeof item === "string" ? parseReminderWindowString(item) : null))
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .sort((a, b) => b.durationMs - a.durationMs);

        if (valid.length > 0) {
          const uniqueKeys = Array.from(new Set(valid.map((w) => w.key)));
          return { windows: uniqueKeys } as SystemSettingsMap[K];
        }
      }
      return structuredClone(defaults);
    }
    case "institution_profile": {
      const merged = {
        name: obj.name ?? DEFAULT_SYSTEM_SETTINGS.institution_profile.name,
        acronym: obj.acronym ?? DEFAULT_SYSTEM_SETTINGS.institution_profile.acronym,
        currentTerm: obj.currentTerm ?? DEFAULT_SYSTEM_SETTINGS.institution_profile.currentTerm,
        timezone: obj.timezone ?? DEFAULT_SYSTEM_SETTINGS.institution_profile.timezone,
      };
      const parsed = institutionProfileSchema.safeParse(merged);
      return (parsed.success ? parsed.data : structuredClone(defaults)) as SystemSettingsMap[K];
    }
  }
}

/**
 * Loads all 5 runtime system settings merged with defaults.
 */
export async function getAllSystemSettings(): Promise<SystemSettingsState> {
  const rows = await prisma.setting.findMany({
    where: {
      key: { in: [...SYSTEM_SETTING_KEYS] },
    },
  });

  const rowMap = new Map(rows.map((r) => [r.key, r]));

  const settings = {
    upload_limits: parseStoredSetting("upload_limits", rowMap.get("upload_limits")?.value),
    progress_weights: parseStoredSetting("progress_weights", rowMap.get("progress_weights")?.value),
    risk_thresholds: parseStoredSetting("risk_thresholds", rowMap.get("risk_thresholds")?.value),
    reminder_windows: parseStoredSetting("reminder_windows", rowMap.get("reminder_windows")?.value),
    institution_profile: parseStoredSetting("institution_profile", rowMap.get("institution_profile")?.value),
  } satisfies SystemSettingsMap;

  const updatedAt: Record<SystemSettingKey, string | null> = {
    upload_limits: rowMap.get("upload_limits")?.updatedAt.toISOString() ?? null,
    progress_weights: rowMap.get("progress_weights")?.updatedAt.toISOString() ?? null,
    risk_thresholds: rowMap.get("risk_thresholds")?.updatedAt.toISOString() ?? null,
    reminder_windows: rowMap.get("reminder_windows")?.updatedAt.toISOString() ?? null,
    institution_profile: rowMap.get("institution_profile")?.updatedAt.toISOString() ?? null,
  };

  return { settings, updatedAt };
}

/**
 * Upserts a validated setting key and records an AuditLog entry.
 */
export async function updateSystemSetting<K extends SystemSettingKey>(
  key: K,
  value: SystemSettingsMap[K],
  caller: { id: string },
  ip: string
) {
  return prisma.$transaction(async (tx) => {
    const saved = await tx.setting.upsert({
      where: { key },
      update: { value: value as unknown as Prisma.InputJsonValue },
      create: {
        key,
        value: value as unknown as Prisma.InputJsonValue,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "SETTING_UPDATED",
        objectType: "Setting",
        objectId: key,
        description: `Updated system setting '${key}'.`,
        ip,
      },
    });

    return {
      key,
      value: parseStoredSetting(key, saved.value),
      updatedAt: saved.updatedAt.toISOString(),
    };
  });
}

/**
 * Resets a setting key back to its default runtime values and records an AuditLog entry.
 */
export async function resetSystemSetting<K extends SystemSettingKey>(
  key: K,
  caller: { id: string },
  ip: string
) {
  const defaultValue = structuredClone(DEFAULT_SYSTEM_SETTINGS[key]);
  return updateSystemSetting(key, defaultValue, caller, ip);
}
