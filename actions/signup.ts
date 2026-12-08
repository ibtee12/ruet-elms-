"use server";

import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/utils/ip";
import {
  completeSignupSchema,
  type CompleteSignupInput,
} from "@/lib/validations/signup";

export interface SignupActionResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

async function getOptionalClientIp(): Promise<string | null> {
  try {
    const headerList = await headers();
    return getClientIp(headerList);
  } catch {
    return null;
  }
}

/**
 * Creates a new STUDENT account after verifying signup details and a dummy email OTP.
 * Role is strictly hardcoded to Role.STUDENT on the server.
 */
export async function createAccountWithDummyOtpAction(
  input: CompleteSignupInput
): Promise<SignupActionResult> {
  try {
    const parsed = completeSignupSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ||
          "Please fix the highlighted fields.",
        fieldErrors,
      };
    }

    const {
      name,
      email,
      password,
      studentId,
      departmentId,
      batch,
      level,
      term,
      otp,
    } = parsed.data;

    // Dummy OTP verification: accepts any non-empty input for now
    if (!otp.trim()) {
      return {
        success: false,
        error: "Please enter the OTP code.",
        fieldErrors: { otp: "Please enter the OTP code." },
      };
    }

    const department = await prisma.department.findFirst({
      where: { id: departmentId, isActive: true },
      select: { id: true, code: true },
    });

    if (!department) {
      return {
        success: false,
        error: "Selected department is unavailable or inactive.",
        fieldErrors: {
          departmentId: "Please choose an active academic department.",
        },
      };
    }

    const [existingEmailUser, existingStudentProfile] = await Promise.all([
      prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true },
      }),
      prisma.studentProfile.findUnique({
        where: { studentId },
        select: { id: true },
      }),
    ]);

    if (existingEmailUser) {
      return {
        success: false,
        error: "An account with this university email is already registered.",
        fieldErrors: {
          email: "This university email is already registered.",
        },
      };
    }

    if (existingStudentProfile) {
      return {
        success: false,
        error: "An account with this Student ID is already registered.",
        fieldErrors: {
          studentId: "This Student ID is already registered.",
        },
      };
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const clientIp = await getOptionalClientIp();

    await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: Role.STUDENT, // Strictly enforce STUDENT role for self-service registration
          isActive: true,
          mustChangePassword: false,
          studentProfile: {
            create: {
              studentId,
              departmentId: department.id,
              batch,
              level,
              term,
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          action: "USER_SELF_REGISTERED",
          objectType: "User",
          objectId: createdUser.id,
          userId: createdUser.id,
          description: `Self-registered student account ${studentId} (${department.code})`,
          ip: clientIp,
        },
      });
    });

    return { success: true };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return {
        success: false,
        error:
          "An account with this university email or Student ID is already registered.",
      };
    }

    return {
      success: false,
      error: "Unable to create account right now. Please try again shortly.",
    };
  }
}
