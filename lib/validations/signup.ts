import { z } from "zod";
import { validatePasswordAgainstPolicy } from "@/lib/validations/password";

export const RUET_EMAIL_REGEX = /^[^\s@]+@([a-z0-9-]+\.)*ruet\.ac\.bd$/i;

const signupBaseFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be between 2 and 100 characters.")
    .max(100, "Full name cannot exceed 100 characters."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .regex(
      RUET_EMAIL_REGEX,
      "Please use a valid RUET university email (@ruet.ac.bd or @student.ruet.ac.bd)."
    ),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters long."),
  confirmPassword: z.string().min(1, "Please confirm your password."),
  studentId: z
    .string()
    .trim()
    .min(3, "Student ID must be at least 3 characters.")
    .max(20, "Student ID cannot exceed 20 characters."),
  departmentId: z.string().trim().min(1, "Please select a department."),
  batch: z
    .string()
    .trim()
    .min(2, "Series is required (e.g., 22).")
    .max(10, "Series cannot exceed 10 characters."),
  level: z.coerce
    .number({ error: "Year must be between 1 and 4." })
    .int("Year must be a whole number.")
    .min(1, "Year must be between 1st and 4th Year (1-4).")
    .max(4, "Year must be between 1st and 4th Year (1-4)."),
  term: z.coerce
    .number({ error: "Semester must be Odd (1) or Even (2)." })
    .int("Semester must be a whole number.")
    .min(1, "Semester must be Odd (1) or Even (2).")
    .max(2, "Semester must be Odd (1) or Even (2)."),
});

type BaseSignupFields = z.infer<typeof signupBaseFieldsSchema>;

function applySignupRefinements(
  data: BaseSignupFields,
  ctx: z.RefinementCtx
) {
  const policyCheck = validatePasswordAgainstPolicy(data.password, {
    email: data.email,
    studentId: data.studentId,
  });

  if (!policyCheck.valid) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: policyCheck.error || "Password does not meet security policy.",
      path: ["password"],
    });
  }

  if (data.password !== data.confirmPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Passwords do not match.",
      path: ["confirmPassword"],
    });
  }
}

export const signupDetailsSchema =
  signupBaseFieldsSchema.superRefine(applySignupRefinements);

export const completeSignupSchema = signupBaseFieldsSchema
  .extend({
    otp: z.string().trim().min(1, "Please enter the OTP code."),
  })
  .superRefine(applySignupRefinements);

export type SignupDetailsInput = z.infer<typeof signupDetailsSchema>;
export type CompleteSignupInput = z.infer<typeof completeSignupSchema>;
