import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { middleware } from "@/middleware";
import { createAccountWithDummyOtpAction } from "@/actions/signup";

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

describe("Self-Service Student Sign Up & Dummy OTP Verification", () => {
  const createdEmails: string[] = [];
  let activeDepartmentId: string;
  let suffix: string;

  beforeAll(async () => {
    suffix = Date.now().toString().slice(-6);
    const dept = await prisma.department.findFirst({
      where: { isActive: true },
      select: { id: true },
    });
    if (!dept) {
      throw new Error("Expected at least one active department in database.");
    }
    activeDepartmentId = dept.id;
  });

  afterAll(async () => {
    if (createdEmails.length === 0) return;

    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.studentProfile.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
  });

  it("allows unauthenticated requests to /signup in middleware", async () => {
    const req = new NextRequest("http://localhost:3000/signup");
    const res = await middleware(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("creates STUDENT user + StudentProfile for valid @student.ruet.ac.bd and @ruet.ac.bd emails with any dummy OTP", async () => {
    const email1 = `SignupStudent.${suffix}@student.ruet.ac.bd`.toLowerCase();
    const studentId1 = `2299${suffix}`;
    const rawPassword1 = "RuetStrongPass#2026";
    createdEmails.push(email1);

    // Even if an attacker injects an extra role field, server must enforce Role.STUDENT
    const payload1 = {
      name: "Test Student One",
      email: `  SignupStudent.${suffix}@student.ruet.ac.bd `,
      password: rawPassword1,
      confirmPassword: rawPassword1,
      studentId: studentId1,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 3,
      term: 1,
      otp: "123456",
      role: Role.SUPER_ADMIN,
    };

    const res1 = await createAccountWithDummyOtpAction(
      payload1 as Parameters<typeof createAccountWithDummyOtpAction>[0]
    );
    expect(res1.success).toBe(true);

    const createdUser1 = await prisma.user.findUnique({
      where: { email: email1 },
      include: { studentProfile: true },
    });
    expect(createdUser1).not.toBeNull();
    expect(createdUser1?.role).toBe(Role.STUDENT);
    expect(createdUser1?.isActive).toBe(true);
    expect(createdUser1?.mustChangePassword).toBe(false);
    expect(
      await bcrypt.compare(rawPassword1, createdUser1!.passwordHash)
    ).toBe(true);
    expect(createdUser1?.studentProfile?.studentId).toBe(studentId1);
    expect(createdUser1?.studentProfile?.departmentId).toBe(activeDepartmentId);
    expect(createdUser1?.studentProfile?.batch).toBe("2022");
    expect(createdUser1?.studentProfile?.level).toBe(3);
    expect(createdUser1?.studentProfile?.term).toBe(1);

    // Also accept @ruet.ac.bd domain with non-numeric dummy OTP ("test")
    const email2 = `signup_root_${suffix}@ruet.ac.bd`;
    const studentId2 = `2298${suffix}`;
    createdEmails.push(email2);

    const res2 = await createAccountWithDummyOtpAction({
      name: "Test Student Two",
      email: email2,
      password: rawPassword1,
      confirmPassword: rawPassword1,
      studentId: studentId2,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 2,
      term: 2,
      otp: "test",
    });
    expect(res2.success).toBe(true);
  });

  it("rejects non-university emails cleanly", async () => {
    const resGmail = await createAccountWithDummyOtpAction({
      name: "External User",
      email: `user_${suffix}@gmail.com`,
      password: "RuetStrongPass#2026",
      confirmPassword: "RuetStrongPass#2026",
      studentId: `2297${suffix}`,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 1,
      term: 1,
      otp: "123456",
    });
    expect(resGmail.success).toBe(false);
    expect(resGmail.fieldErrors?.email).toBeDefined();

    const resLookalike = await createAccountWithDummyOtpAction({
      name: "External User",
      email: `user_${suffix}@notruet.ac.bd`,
      password: "RuetStrongPass#2026",
      confirmPassword: "RuetStrongPass#2026",
      studentId: `2296${suffix}`,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 1,
      term: 1,
      otp: "123456",
    });
    expect(resLookalike.success).toBe(false);
    expect(resLookalike.fieldErrors?.email).toBeDefined();
  });

  it("rejects empty or whitespace OTP cleanly", async () => {
    const res = await createAccountWithDummyOtpAction({
      name: "No OTP User",
      email: `nootp_${suffix}@student.ruet.ac.bd`,
      password: "RuetStrongPass#2026",
      confirmPassword: "RuetStrongPass#2026",
      studentId: `2295${suffix}`,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 1,
      term: 1,
      otp: "   ",
    });

    expect(res.success).toBe(false);
    expect(res.fieldErrors?.otp).toBeDefined();
  });

  it("rejects duplicate email and duplicate studentId cleanly", async () => {
    const existingEmail = `dup_${suffix}@student.ruet.ac.bd`;
    const existingStudentId = `2294${suffix}`;
    createdEmails.push(existingEmail);

    const first = await createAccountWithDummyOtpAction({
      name: "Original Student",
      email: existingEmail,
      password: "RuetStrongPass#2026",
      confirmPassword: "RuetStrongPass#2026",
      studentId: existingStudentId,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 1,
      term: 1,
      otp: "123456",
    });
    expect(first.success).toBe(true);

    // Duplicate email with new studentId
    const dupEmailRes = await createAccountWithDummyOtpAction({
      name: "Duplicate Email Student",
      email: existingEmail.toUpperCase(),
      password: "RuetStrongPass#2026",
      confirmPassword: "RuetStrongPass#2026",
      studentId: `2293${suffix}`,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 1,
      term: 1,
      otp: "123456",
    });
    expect(dupEmailRes.success).toBe(false);
    expect(dupEmailRes.fieldErrors?.email).toMatch(/already registered/i);

    // Duplicate studentId with new email
    const dupIdRes = await createAccountWithDummyOtpAction({
      name: "Duplicate ID Student",
      email: `fresh_${suffix}@student.ruet.ac.bd`,
      password: "RuetStrongPass#2026",
      confirmPassword: "RuetStrongPass#2026",
      studentId: existingStudentId,
      departmentId: activeDepartmentId,
      batch: "2022",
      level: 1,
      term: 1,
      otp: "123456",
    });
    expect(dupIdRes.success).toBe(false);
    expect(dupIdRes.fieldErrors?.studentId).toMatch(/already registered/i);
  });
});
