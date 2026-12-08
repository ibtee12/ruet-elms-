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
