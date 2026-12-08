"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { createAccountWithDummyOtpAction } from "@/actions/signup";
import { signupDetailsSchema } from "@/lib/validations/signup";
import { SEMESTER_OPTIONS, YEAR_OPTIONS } from "@/lib/academic-format";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";

const CSE_BUILDING_BLUR =
  "data:image/webp;base64,UklGRmYAAABXRUJQVlA4IFoAAADwAQCdASoQAAsAA4BaJZQC7AYwxdOXlgAA/u+FXnI+B7Gn5PqyfBtvXRYGK4VLyEhuzPcwBVpupMPcVSpQK5uC5ih5giLJ3W5idlGkBs9SFUu4ZOEAXFjAAAA=";

export interface SignupDepartmentOption {
  id: string;
  code: string;
  name: string;
}

interface SignupFormProps {
  departments: SignupDepartmentOption[];
}

export function SignupForm({ departments }: SignupFormProps) {
  const router = useRouter();

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [studentId, setStudentId] = React.useState("");
  const [departmentId, setDepartmentId] = React.useState(
    departments[0]?.id ?? ""
  );
  const [batch, setBatch] = React.useState("22");
  const [level, setLevel] = React.useState(1);
  const [term, setTerm] = React.useState(1);
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [otp, setOtp] = React.useState("");

  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [otpSent, setOtpSent] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [bgFailed, setBgFailed] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>(
    {}
  );

  const selectedDepartment = React.useMemo(
    () => departments.find((d) => d.id === departmentId),
    [departments, departmentId]
  );

  function clearFieldError(field: string) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  }

  function handleSendOtp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    const parsed = signupDetailsSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
      studentId,
      departmentId,
      batch,
      level,
      term,
    });

    if (!parsed.success) {
      const nextFieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextFieldErrors[key]) {
          nextFieldErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextFieldErrors);
      setErrorMessage(
        parsed.error.issues[0]?.message ||
          "Please fix the highlighted fields before requesting an OTP."
      );
      return;
    }

    setFieldErrors({});
    setEmail(parsed.data.email);
    setOtpSent(true);
    toast.success(
      `OTP sent to ${parsed.data.email}. Enter any code below to verify.`
    );
  }

  function handleResendOtp() {
    const normalizedEmail = email.trim().toLowerCase();
    toast.success(
      `OTP resent to ${normalizedEmail}. Enter any code below to verify.`
    );
  }

  async function handleVerifyAndCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (!otp.trim()) {
      setFieldErrors({ otp: "Please enter the OTP code." });
      setErrorMessage("Please enter the OTP code.");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await createAccountWithDummyOtpAction({
        name,
        email,
        password,
        confirmPassword,
        studentId,
        departmentId,
        batch,
        level,
        term,
        otp,
      });

      if (!result.success) {
        const nextFieldErrors = result.fieldErrors ?? {};
        setFieldErrors(nextFieldErrors);
        setErrorMessage(result.error || "Unable to create account.");

        // If validation/conflict error is on step-1 fields, return to edit view automatically
        const hasStepOneError = Object.keys(nextFieldErrors).some(
          (key) => key !== "otp"
        );
        if (hasStepOneError) {
          setOtpSent(false);
        }

        toast.error(result.error || "Unable to create account.");
        return;
      }

      toast.success("Account created successfully! Please sign in.");
      router.push("/login?registered=1");
      router.refresh();
    } catch {
      setErrorMessage("Unable to create account right now. Please try again.");
      toast.error("Unable to create account right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClassName =
    "w-full rounded-[10px] border border-slate-300 dark:border-white/20 bg-white/95 dark:bg-[#0A1B33]/85 px-3.5 py-2.5 text-sm text-[#0F2A4A] dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7D7C] dark:focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

  const labelClassName =
    "block text-xs sm:text-sm font-semibold text-[#0F2A4A] dark:text-[#F1F5F9]";

  return (
    <main className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-6 overflow-x-hidden bg-[#0F2A4A]">
      {/* Background campus photo matching /login */}
      {!bgFailed && (
        <div
          aria-hidden="true"
          className="fixed -inset-6 pointer-events-none overflow-hidden select-none"
        >
          <div className="relative w-full h-full">
            <Image
              src="/images/ruet-cse-building.webp"
              alt=""
              fill
              priority
              placeholder="blur"
              blurDataURL={CSE_BUILDING_BLUR}
              sizes="100vw"
              onError={() => setBgFailed(true)}
              className="object-cover object-center"
              style={{
                filter: "blur(5px) saturate(1.05)",
                transform: "scale(1.03)",
              }}
            />
          </div>
        </div>
      )}

      {/* Balanced overlay */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-br from-[#0F2A4A]/65 via-[#0E355D]/50 to-[#0B7D7C]/45"
      />

      {/* Top right theme toggle */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20">
        <div className="p-1 rounded-full bg-black/20 backdrop-blur-md border border-white/20">
          <ThemeToggle />
        </div>
      </div>

      {/* Centered Glass Card */}
      <div className="relative z-10 w-full max-w-[540px] my-8 rounded-[16px] p-6 sm:p-8 bg-[rgba(255,255,255,0.90)] dark:bg-[rgba(15,42,74,0.78)] text-[#1E293B] dark:text-white border border-white/70 dark:border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.35)] glass-card-blur transition-colors">
        {/* Card Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <Link
            href="/"
            className="group flex flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7D7C] dark:focus-visible:ring-[#2DD4BF] rounded-lg p-1"
          >
            <div className="relative w-12 h-14 sm:w-14 sm:h-16 mb-2 transition-transform duration-200 group-hover:scale-105">
              <Image
                src="/images/ruet-logo.webp"
                alt="RUET Logo"
                fill
                priority
                className="object-contain drop-shadow-sm"
              />
            </div>
            <span className="text-[10px] sm:text-[11px] uppercase tracking-wider font-bold text-[#0B7D7C] dark:text-[#2DD4BF]">
              Rajshahi University of Eng. &amp; Tech.
            </span>
            <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F2A4A] dark:text-white">
              Create Student Account
            </span>
          </Link>
          <p className="text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1] mt-1">
            Self-service RUET ELMS registration with university email verification
          </p>
        </div>

        {/* Error Alert Banner */}
        {errorMessage && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-5 p-3.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 flex items-start gap-2.5 text-xs sm:text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <span className="font-semibold">{errorMessage}</span>
          </div>
        )}

        {!otpSent ? (
          <form onSubmit={handleSendOtp} className="space-y-4" noValidate>
            {/* Name & Student ID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="signup-name" className={labelClassName}>
                  Full Name{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError("name");
                  }}
                  placeholder="e.g. MD. Anonnoy"
                  className={inputClassName}
                  required
                />
                {fieldErrors.name && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-student-id" className={labelClassName}>
                  Student ID{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  id="signup-student-id"
                  type="text"
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value);
                    clearFieldError("studentId");
                  }}
                  placeholder="e.g. 2203099"
                  className={inputClassName}
                  required
                />
                {fieldErrors.studentId && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.studentId}
                  </p>
                )}
              </div>
            </div>

            {/* University Email */}
            <div className="space-y-1.5">
              <label htmlFor="signup-email" className={labelClassName}>
                University Email{" "}
                <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                placeholder="e.g. 2203099@student.ruet.ac.bd"
                className={inputClassName}
                required
              />
              {fieldErrors.email ? (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.email}
                </p>
              ) : (
                <p className="text-[11px] text-[#475569] dark:text-slate-400">
                  Must end with @ruet.ac.bd or @student.ruet.ac.bd
                </p>
              )}
            </div>

            {/* Department & Series */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="signup-department" className={labelClassName}>
                  Department{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <select
                  id="signup-department"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    clearFieldError("departmentId");
                  }}
                  className={inputClassName}
                  required
                >
                  {departments.length === 0 ? (
                    <option value="">No active departments</option>
                  ) : (
                    departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.code} — {dept.name}
                      </option>
                    ))
                  )}
                </select>
                {fieldErrors.departmentId && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.departmentId}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-batch" className={labelClassName}>
                  Series <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  id="signup-batch"
                  type="text"
                  value={batch}
                  onChange={(e) => {
                    setBatch(e.target.value);
                    clearFieldError("batch");
                  }}
                  placeholder="e.g. 22"
                  className={inputClassName}
                  required
                />
                {fieldErrors.batch && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.batch}
                  </p>
                )}
              </div>
            </div>

            {/* Year & Semester */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="signup-level" className={labelClassName}>
                  Year <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <select
                  id="signup-level"
                  value={level}
                  onChange={(e) => setLevel(Number(e.target.value))}
                  className={inputClassName}
                >
                  {YEAR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="signup-term" className={labelClassName}>
                  Semester{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <select
                  id="signup-term"
                  value={term}
                  onChange={(e) => setTerm(Number(e.target.value))}
                  className={inputClassName}
                >
                  {SEMESTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Password & Confirm Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="signup-password" className={labelClassName}>
                  Password{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError("password");
                    }}
                    placeholder="Min. 10 characters"
                    className={`${inputClassName} pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#0F2A4A] dark:hover:text-white rounded-md"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="signup-confirm-password"
                  className={labelClassName}
                >
                  Confirm Password{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <div className="relative">
                  <input
                    id="signup-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError("confirmPassword");
                    }}
                    placeholder="Re-enter password"
                    className={`${inputClassName} pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#0F2A4A] dark:hover:text-white rounded-md"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>
            </div>

            <Button
              type="submit"
              disabled={departments.length === 0}
              className="w-full min-h-[44px] text-sm font-bold tracking-wide shadow-md mt-2 bg-[#0B7D7C] hover:bg-[#096968] text-white dark:bg-[#2DD4BF] dark:hover:bg-[#5EEAD4] dark:text-[#06201F] transition-colors"
            >
              Send OTP
            </Button>
          </form>
        ) : (
          <form
            onSubmit={handleVerifyAndCreate}
            className="space-y-4"
            noValidate
          >
            {/* OTP Sent Info Banner */}
            <div className="p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5 text-xs sm:text-sm">
              <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  OTP sent to <span className="font-mono">{email}</span>
                </p>
                <p className="text-xs opacity-90">
                  Enter any non-empty verification code below to verify your
                  university email and activate your account.
                </p>
              </div>
            </div>

            {/* Account Summary Pill */}
            <div className="p-3 rounded-xl bg-slate-100/90 dark:bg-[#0A1B33]/85 border border-slate-200 dark:border-white/10 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#0F2A4A] dark:text-slate-200">
                <CheckCircle2 className="w-4 h-4 text-[#0B7D7C] dark:text-[#2DD4BF] shrink-0" />
                <span>
                  <strong>{name}</strong> ({studentId} •{" "}
                  {selectedDepartment?.code ?? "RUET"})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOtpSent(false);
                  setErrorMessage(null);
                }}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B7D7C] dark:text-[#2DD4BF] hover:underline"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Edit Details</span>
              </button>
            </div>

            {/* OTP Field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="signup-otp" className={labelClassName}>
                  Verification OTP{" "}
                  <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B7D7C] dark:text-[#2DD4BF] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Resend OTP</span>
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-otp"
                  type="text"
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value);
                    clearFieldError("otp");
                  }}
                  placeholder="Enter any OTP code (e.g. 123456)"
                  disabled={isSubmitting}
                  className={`${inputClassName} pl-10 font-mono tracking-wider`}
                  required
                />
              </div>
              {fieldErrors.otp && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.otp}
                </p>
              )}
            </div>

            <Button
              type="submit"
              isLoading={isSubmitting}
              className="w-full min-h-[44px] text-sm font-bold tracking-wide shadow-md bg-[#0B7D7C] hover:bg-[#096968] text-white dark:bg-[#2DD4BF] dark:hover:bg-[#5EEAD4] dark:text-[#06201F] transition-colors"
            >
              Submit OTP &amp; Create Account
            </Button>
          </form>
        )}

        {/* Sign In Link */}
        <div className="mt-6 pt-4 border-t border-slate-300/80 dark:border-white/15 text-center text-xs sm:text-sm text-[#475569] dark:text-[#CBD5E1]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-bold text-[#0B7D7C] dark:text-[#2DD4BF] hover:underline underline-offset-4"
          >
            Sign in
          </Link>
        </div>

        <div className="mt-4 text-center text-[11px] text-[#64748B] dark:text-slate-400">
          <p>© {new Date().getFullYear()} RUET • Kazla, Rajshahi-6204</p>
        </div>
      </div>
    </main>
  );
}
