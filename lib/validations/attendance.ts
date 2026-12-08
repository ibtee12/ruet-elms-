import { z } from "zod";

export const attendanceStatusSchema = z.enum([
  "PRESENT",
  "ABSENT",
  "LATE",
  "EXCUSED",
]);

export type AttendanceStatusInput = z.infer<typeof attendanceStatusSchema>;

export const createAttendanceSessionSchema = z.object({
  offeringId: z.string().trim().min(1, "Offering ID is required."),
  sectionId: z.string().trim().min(1, "Section is required."),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
    .refine((val) => {
      const d = new Date(`${val}T00:00:00.000Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(val);
    }, "Invalid calendar date."),
  sessionNo: z.coerce
    .number()
    .int("Session number must be a whole number.")
    .min(1, "Session number must be at least 1.")
    .max(10, "Session number cannot exceed 10.")
    .default(1),
  topic: z
    .string()
    .trim()
    .max(200, "Topic cannot exceed 200 characters.")
    .optional(),
});

export const attendanceRecordEntrySchema = z.object({
  studentId: z.string().trim().min(1, "Student ID is required."),
  status: attendanceStatusSchema,
  note: z
    .string()
    .trim()
    .max(250, "Note cannot exceed 250 characters.")
    .optional(),
});

export const saveAttendanceRecordsSchema = z.object({
  offeringId: z.string().trim().min(1, "Offering ID is required."),
  sessionId: z.string().trim().min(1, "Session ID is required."),
  records: z
    .array(attendanceRecordEntrySchema)
    .min(1, "At least one attendance record is required.")
    .max(500, "Too many records in a single batch."),
});

export const deleteAttendanceSessionSchema = z.object({
  offeringId: z.string().trim().min(1, "Offering ID is required."),
  sessionId: z.string().trim().min(1, "Session ID is required."),
});

export type CreateAttendanceSessionInput = z.infer<
  typeof createAttendanceSessionSchema
>;
export type SaveAttendanceRecordsInput = z.infer<
  typeof saveAttendanceRecordsSchema
>;
export type DeleteAttendanceSessionInput = z.infer<
  typeof deleteAttendanceSessionSchema
>;
