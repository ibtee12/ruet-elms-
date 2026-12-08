import { z } from "zod";

const optionalTrimmedText = (maxLen: number, fieldLabel: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${fieldLabel} must be at most ${maxLen} characters.`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

export const createDepartmentEventSchema = z
  .object({
    departmentId: z.string().trim().min(1, "Department is required."),
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters.")
      .max(150, "Title must be at most 150 characters."),
    description: optionalTrimmedText(2000, "Description"),
    location: optionalTrimmedText(150, "Location"),
    startAt: z.coerce.date({
      error: "Valid start date and time is required.",
    }),
    endAt: z.coerce.date({
      error: "Valid end date and time is required.",
    }),
  })
  .refine(
    (data) =>
      !Number.isNaN(data.startAt.getTime()) &&
      !Number.isNaN(data.endAt.getTime()) &&
      data.startAt.getTime() <= data.endAt.getTime(),
    {
      message: "End time must be on or after start time.",
      path: ["endAt"],
    }
  );

export const deleteDepartmentEventSchema = z.object({
  eventId: z.string().trim().min(1, "Event ID is required."),
});

export type CreateDepartmentEventInput = {
  departmentId: string;
  title: string;
  description?: string | null;
  location?: string | null;
  startAt: Date | string;
  endAt: Date | string;
};

export type DeleteDepartmentEventInput = z.infer<
  typeof deleteDepartmentEventSchema
>;

export const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const classScheduleSchema = z
  .object({
    offeringId: z.string().trim().min(1, "Course offering is required."),
    sectionId: optionalTrimmedText(100, "Section ID"),
    dayOfWeek: z.coerce
      .number({ error: "Day of week is required." })
      .int("Day of week must be a whole number.")
      .min(0, "Day of week must be between 0 (Sun) and 6 (Sat).")
      .max(6, "Day of week must be between 0 (Sun) and 6 (Sat)."),
    startTime: z
      .string()
      .trim()
      .regex(
        TIME_24H_REGEX,
        "Start time must be in valid 24-hour HH:mm format."
      ),
    endTime: z
      .string()
      .trim()
      .regex(
        TIME_24H_REGEX,
        "End time must be in valid 24-hour HH:mm format."
      ),
    room: optionalTrimmedText(100, "Room"),
    effectiveFrom: z.coerce.date({
      error: "Valid effective start date is required.",
    }),
    effectiveTo: z.coerce.date({
      error: "Valid effective end date is required.",
    }),
  })
  .superRefine((data, ctx) => {
    if (
      TIME_24H_REGEX.test(data.startTime) &&
      TIME_24H_REGEX.test(data.endTime) &&
      data.startTime >= data.endTime
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be after start time.",
        path: ["endTime"],
      });
    }

    if (
      !Number.isNaN(data.effectiveFrom.getTime()) &&
      !Number.isNaN(data.effectiveTo.getTime()) &&
      data.effectiveFrom.getTime() > data.effectiveTo.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Effective end date must be on or after effective start date.",
        path: ["effectiveTo"],
      });
    }
  });

export const deleteClassScheduleSchema = z.object({
  scheduleId: z.string().trim().min(1, "Schedule ID is required."),
});

export type CreateClassScheduleInput = {
  offeringId: string;
  sectionId?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room?: string | null;
  effectiveFrom: Date | string;
  effectiveTo: Date | string;
};

export type DeleteClassScheduleInput = z.infer<
  typeof deleteClassScheduleSchema
>;
