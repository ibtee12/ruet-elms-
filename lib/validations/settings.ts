import { z } from "zod";
import { DEFAULT_PROGRESS_WEIGHTS } from "@/lib/analytics/progress";
import { DEFAULT_RISK_CONFIG } from "@/lib/analytics/risk";

export const SYSTEM_SETTING_KEYS = [
  "upload_limits",
  "progress_weights",
  "risk_thresholds",
  "reminder_windows",
  "institution_profile",
] as const;

export type SystemSettingKey = (typeof SYSTEM_SETTING_KEYS)[number];

export const systemSettingKeySchema = z.enum(SYSTEM_SETTING_KEYS);

export function isValidIanaTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const uploadLimitsSchema = z.object({
  maxMaterialSizeMb: z.coerce
    .number()
    .int("Material size limit must be a whole number.")
    .min(1, "Material size limit must be at least 1 MB.")
    .max(200, "Material size limit cannot exceed 200 MB."),
  maxAssignmentSizeMb: z.coerce
    .number()
    .int("Assignment size limit must be a whole number.")
    .min(1, "Assignment size limit must be at least 1 MB.")
    .max(200, "Assignment size limit cannot exceed 200 MB."),
});

export const progressWeightsSchema = z
  .object({
    lecture: z.coerce
      .number()
      .min(0, "Lecture weight cannot be negative.")
      .max(1, "Lecture weight cannot exceed 1."),
    assignment: z.coerce
      .number()
      .min(0, "Assignment weight cannot be negative.")
      .max(1, "Assignment weight cannot exceed 1."),
    quiz: z.coerce
      .number()
      .min(0, "Quiz weight cannot be negative.")
      .max(1, "Quiz weight cannot exceed 1."),
  })
  .refine((w) => w.lecture + w.assignment + w.quiz > 0, {
    message: "At least one progress weight must be greater than 0.",
    path: ["lecture"],
  });

export const riskThresholdsSchema = z.object({
  lowQuizAverageThreshold: z.coerce
    .number()
    .min(0, "Quiz average threshold must be at least 0%.")
    .max(100, "Quiz average threshold cannot exceed 100%."),
  lowQuizAveragePoints: z.coerce
    .number()
    .int("Risk points must be a whole number.")
    .min(0, "Risk points cannot be negative.")
    .max(100, "Risk points cannot exceed 100."),
  lateSubmissionsThreshold: z.coerce
    .number()
    .int("Late submissions threshold must be a whole number.")
    .min(1, "Late submissions threshold must be at least 1.")
    .max(20, "Late submissions threshold cannot exceed 20."),
  lateSubmissionsPoints: z.coerce
    .number()
    .int("Risk points must be a whole number.")
    .min(0, "Risk points cannot be negative.")
    .max(100, "Risk points cannot exceed 100."),
  missedAssignmentsPoints: z.coerce
    .number()
    .int("Risk points must be a whole number.")
    .min(0, "Risk points cannot be negative.")
    .max(100, "Risk points cannot exceed 100."),
  inactiveDaysThreshold: z.coerce
    .number()
    .int("Inactive days threshold must be a whole number.")
    .min(1, "Inactive days threshold must be at least 1 day.")
    .max(60, "Inactive days threshold cannot exceed 60 days."),
  inactiveDaysPoints: z.coerce
    .number()
    .int("Risk points must be a whole number.")
    .min(0, "Risk points cannot be negative.")
    .max(100, "Risk points cannot exceed 100."),
  lowAssignmentAverageThreshold: z.coerce
    .number()
    .min(0, "Assignment average threshold must be at least 0%.")
    .max(100, "Assignment average threshold cannot exceed 100%."),
  lowAssignmentAveragePoints: z.coerce
    .number()
    .int("Risk points must be a whole number.")
    .min(0, "Risk points cannot be negative.")
    .max(100, "Risk points cannot exceed 100."),
});

export const reminderWindowTokenSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[1-9]\d*(d|h|m)$/,
    "Reminder window must be a positive integer followed by d, h, or m (e.g. 7d, 6h, 30m)."
  );

export const reminderWindowsSchema = z.object({
  windows: z
    .array(reminderWindowTokenSchema)
    .min(1, "At least one reminder window is required.")
    .max(10, "A maximum of 10 reminder windows is supported.")
    .transform((arr) => Array.from(new Set(arr))),
});

export const institutionProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Institution name must be at least 2 characters.")
    .max(150, "Institution name cannot exceed 150 characters."),
  acronym: z
    .string()
    .trim()
    .min(1, "Acronym is required.")
    .max(20, "Acronym cannot exceed 20 characters."),
  currentTerm: z
    .string()
    .trim()
    .min(2, "Current term must be at least 2 characters.")
    .max(60, "Current term cannot exceed 60 characters."),
  timezone: z
    .string()
    .trim()
    .min(1, "Timezone is required.")
    .refine(isValidIanaTimeZone, {
      message: "Must be a valid IANA timezone (e.g. Asia/Dhaka).",
    }),
});

export type UploadLimitsSetting = z.infer<typeof uploadLimitsSchema>;
export type ProgressWeightsSetting = z.infer<typeof progressWeightsSchema>;
export type RiskThresholdsSetting = z.infer<typeof riskThresholdsSchema>;
export type ReminderWindowsSetting = z.infer<typeof reminderWindowsSchema>;
export type InstitutionProfileSetting = z.infer<typeof institutionProfileSchema>;

export interface SystemSettingsMap {
  upload_limits: UploadLimitsSetting;
  progress_weights: ProgressWeightsSetting;
  risk_thresholds: RiskThresholdsSetting;
  reminder_windows: ReminderWindowsSetting;
  institution_profile: InstitutionProfileSetting;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsMap = {
  upload_limits: {
    maxMaterialSizeMb: 50,
    maxAssignmentSizeMb: 15,
  },
  progress_weights: {
    lecture: DEFAULT_PROGRESS_WEIGHTS.lecture,
    assignment: DEFAULT_PROGRESS_WEIGHTS.assignment,
    quiz: DEFAULT_PROGRESS_WEIGHTS.quiz,
  },
  risk_thresholds: {
    ...DEFAULT_RISK_CONFIG,
  },
  reminder_windows: {
    windows: ["7d", "3d", "1d", "6h", "1h"],
  },
  institution_profile: {
    name: "Rajshahi University of Engineering & Technology",
    acronym: "RUET",
    currentTerm: "Even Term 2026",
    timezone: "Asia/Dhaka",
  },
};

export const SETTING_SCHEMAS: {
  [K in SystemSettingKey]: z.ZodType<SystemSettingsMap[K]>;
} = {
  upload_limits: uploadLimitsSchema,
  progress_weights: progressWeightsSchema,
  risk_thresholds: riskThresholdsSchema,
  reminder_windows: reminderWindowsSchema,
  institution_profile: institutionProfileSchema,
};

export function validateSettingValue<K extends SystemSettingKey>(
  key: K,
  value: unknown
) {
  return SETTING_SCHEMAS[key].safeParse(value);
}
