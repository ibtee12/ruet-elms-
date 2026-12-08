"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/session";
import { getClientIp } from "@/lib/utils/ip";
import {
  systemSettingKeySchema,
  SystemSettingKey,
  SystemSettingsMap,
  validateSettingValue,
} from "@/lib/validations/settings";
import {
  updateSystemSetting,
  resetSystemSetting,
} from "@/services/settings";

async function getSafeClientIp(): Promise<string> {
  try {
    const headerList = await headers();
    return getClientIp(headerList);
  } catch {
    return "127.0.0.1";
  }
}

export type SettingActionResult<K extends SystemSettingKey = SystemSettingKey> =
  | {
      success: true;
      key: K;
      value: SystemSettingsMap[K];
      updatedAt: string;
    }
  | {
      success: false;
      error: string;
      fieldErrors?: Record<string, string>;
    };

/**
 * Updates a global system setting. Restricted to SUPER_ADMIN.
 */
export async function updateSystemSettingAction<K extends SystemSettingKey>(
  key: K,
  value: unknown
): Promise<SettingActionResult<K>> {
  const caller = await requireRole(Role.SUPER_ADMIN);

  const keyParsed = systemSettingKeySchema.safeParse(key);
  if (!keyParsed.success) {
    return {
      success: false,
      error: "Invalid system setting key.",
    };
  }

  const parsed = validateSettingValue(keyParsed.data, value);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const pathKey = issue.path.join(".") || "form";
      if (!fieldErrors[pathKey]) {
        fieldErrors[pathKey] = issue.message;
      }
    }
    return {
      success: false,
      error: parsed.error.issues[0]?.message || "Validation failed.",
      fieldErrors,
    };
  }

  const ip = await getSafeClientIp();
  const saved = await updateSystemSetting(
    keyParsed.data,
    parsed.data as SystemSettingsMap[typeof keyParsed.data],
    caller,
    ip
  );

  revalidatePath("/admin/settings");

  return {
    success: true,
    key: keyParsed.data as K,
    value: saved.value as SystemSettingsMap[K],
    updatedAt: saved.updatedAt,
  };
}

/**
 * Resets a global system setting back to defaults. Restricted to SUPER_ADMIN.
 */
export async function resetSystemSettingAction<K extends SystemSettingKey>(
  key: K
): Promise<SettingActionResult<K>> {
  const caller = await requireRole(Role.SUPER_ADMIN);

  const keyParsed = systemSettingKeySchema.safeParse(key);
  if (!keyParsed.success) {
    return {
      success: false,
      error: "Invalid system setting key.",
    };
  }

  const ip = await getSafeClientIp();
  const saved = await resetSystemSetting(keyParsed.data, caller, ip);

  revalidatePath("/admin/settings");

  return {
    success: true,
    key: keyParsed.data as K,
    value: saved.value as SystemSettingsMap[K],
    updatedAt: saved.updatedAt,
  };
}
