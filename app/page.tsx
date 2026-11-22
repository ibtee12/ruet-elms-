import Link from "next/link";
import Image from "next/image";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  BookOpen,
  FileCheck2,
  TrendingUp,
  Clock,
  ArrowRight,
  LogIn,
  CheckCircle2,
  Sparkles,
  Layers,
} from "lucide-react";
import { ThemeToggle } from "@/components/shared/theme-toggle";

const CSE_BUILDING_BLUR =
  "data:image/webp;base64,UklGRmYAAABXRUJQVlA4IFoAAADwAQCdASoQAAsAA4BaJZQC7AYwxdOXlgAA/u+FXnI+B7Gn5PqyfBtvXRYGK4VLyEhuzPcwBVpupMPcVSpQK5uC5ih5giLJ3W5idlGkBs9SFUu4ZOEAXFjAAAA=";

export default async function Home() {
  const session = await getServerSession(authOptions);

  if (session?.user?.id) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#071322] text-[#0F172A] dark:text-[#F8FAFC] transition-colors selection:bg-[#0B7D7C]/20 selection:text-[#0B7D7C]">
      {/* 1. NAVIGATION BAR */}
      <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#0B223D]/85 backdrop-blur-md text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          {/* Brand Wordmark & Logo */}
          <Link
            href="/"
            className="flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg p-1"
            aria-label="RUET ELMS Home"
          >
            <div className="relative w-9 h-11 sm:w-10 sm:h-12 shrink-0 transition-transform duration-200 group-hover:scale-105">
              <Image
                src="/images/ruet-logo.webp"
                alt="RUET Logo"
                fill
                priority
                className="object-contain drop-shadow-xs"
              />
            </div>
            <div>
              <span className="text-[10px] sm:text-[11px] uppercase tracking-wider font-bold text-teal-300 block leading-none">
                Rajshahi University of Eng. &amp; Tech.
              </span>
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white block mt-0.5">
                RUET ELMS
              </span>
            </div>
          </Link>

          {/* Right Controls: Theme Toggle & Sign in Button */}
          <div className="flex items-center gap-3 sm:gap-4">
            <ThemeToggle />
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#071E3D] text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-400"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Sign in</span>
            </Link>
          </div>
        </div>
      </header>

      {/* 2. MAIN HERO SECTION (Full-bleed immersive CSE building background) */}
      <main className="flex-1 flex flex-col justify-center">
        <section className="relative overflow-hidden py-16 sm:py-24 lg:py-28 min-h-[580px] lg:min-h-[660px] flex items-center bg-[#071322]">
          {/* Full-width CSE building background image with blur placeholder */}
          <div
            aria-hidden="true"
            className="absolute inset-0 select-none pointer-events-none overflow-hidden"
          >
            <Image
              src="/images/ruet-cse-building.webp"
              alt="RUET CSE Building"
              fill
              priority
              placeholder="blur"
              blurDataURL={CSE_BUILDING_BLUR}
              sizes="100vw"
              className="object-cover object-center scale-[1.01] transform"
            />
            {/* Multi-layered cinematic gradient overlays:
                - Gentle navy blend to harmonize colors
                - Horizontal gradient: dense on the left for text contrast, open on the right to reveal the building
                - Subtle bottom gradient for a smooth transition */}
            <div className="absolute inset-0 bg-[#0B223D]/30 mix-blend-multiply" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#07172B]/95 via-[#0A2242]/75 to-[#07172B]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071322] via-transparent to-transparent" />
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
              {/* Left Column: Headline, Description, CTA */}
              <div className="lg:col-span-7 flex flex-col items-start text-left space-y-6 sm:space-y-7">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white/10 text-teal-300 dark:text-teal-300 backdrop-blur-md border border-white/20 shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                  <span>Centralized Academic Portal • RUET</span>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.12]">
                    Learn. Submit. <br className="hidden sm:inline" />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-300 via-cyan-300 to-sky-400 drop-shadow-xs">
                      Track your progress.
                    </span>
                  </h1>
                  <p className="text-base sm:text-lg text-slate-200 max-w-xl font-normal leading-relaxed drop-shadow-xs">
                    The centralized academic portal for course materials, assignments, and real-time grades at RUET.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto pt-1">
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-teal-400 hover:bg-teal-300 text-[#071E3D] text-sm sm:text-base font-bold shadow-lg shadow-teal-500/20 hover:shadow-xl transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-400"
                  >
                    <span>Sign in to ELMS</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>

                  <a
                    href="#features"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm sm:text-base font-semibold backdrop-blur-md border border-white/20 shadow-xs transition-colors"
                  >
                    <Layers className="w-4 h-4 shrink-0 text-teal-300" />
                    <span>Explore Features</span>
                  </a>
                </div>

                {/* RUET institutional reassurance indicator */}
                <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-400" />
                    <span>Secure University Auth</span>
                  </div>
                  <span className="text-white/30">•</span>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-400" />
                    <span>Instant Grade Sync</span>
                  </div>
                  <span className="text-white/30">•</span>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-400" />
                    <span>Active Semester 2026</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Floating glassmorphic widgets directly over the building backdrop */}
              <div className="lg:col-span-5 w-full">
                <div className="relative mx-auto max-w-md lg:max-w-none flex flex-col gap-4">
                  {/* Floating Card 1: Deadline Card */}
                  <div className="rounded-2xl p-4 bg-white/90 dark:bg-[#0E2644]/90 backdrop-blur-md border border-white/20 dark:border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.25)] transition-transform hover:-translate-y-0.5 duration-300">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-400">
                            Urgent
                          </span>
                          <span className="text-xs font-semibold text-[#0B7D7C] dark:text-[#2DD4BF]">
                            CSE 3101
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#0F2A4A] dark:text-white leading-snug">
                          Database Assignment
                        </h4>
                        <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          due in 4 hours
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Floating Card 2: Progress Card */}
                  <div className="rounded-2xl p-4 bg-white/90 dark:bg-[#0E2644]/90 backdrop-blur-md border border-white/20 dark:border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.25)] transition-transform hover:-translate-y-0.5 duration-300">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-teal-500/15 text-[#0B7D7C] dark:text-[#2DD4BF] flex items-center justify-center">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                          Course progress
                        </span>
                      </div>
                      <span className="text-xs font-extrabold text-[#0B7D7C] dark:text-[#2DD4BF]">
                        78%
                      </span>
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full bg-slate-200 dark:bg-white/10 rounded-full h-2 overflow-hidden mb-1.5">
                      <div
                        className="bg-gradient-to-r from-[#0B7D7C] to-[#2DD4BF] h-2 rounded-full transition-all duration-500"
                        style={{ width: "78%" }}
                      />
                    </div>
                    <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      Term Even 2026 • 14 of 18 tasks completed
                    </span>
                  </div>

                  {/* Campus Tag Pill */}
                  <div className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/40 backdrop-blur-md border border-white/15 text-white text-xs font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Dept. of Computer Science &amp; Engineering, RUET</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. FEATURES ROW */}
        <section
          id="features"
          className="py-12 sm:py-16 bg-slate-50 dark:bg-[#0A1B33]/50 border-t border-slate-200/60 dark:border-white/5"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12 space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F2A4A] dark:text-white">
                Engineered for Academic Excellence
              </h2>
              <p className="text-sm sm:text-base text-[#64748B] dark:text-[#94A3B8]">
                Everything RUET students, faculty, and administrators need in one unified ecosystem.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {/* Feature 1: Courses and materials */}
              <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-[#0F2A4A]/50 border border-slate-200/80 dark:border-white/10 shadow-sm hover:shadow-md transition-all group">
                <div className="w-12 h-12 rounded-xl bg-[#0F2A4A]/10 dark:bg-teal-500/15 text-[#0F2A4A] dark:text-[#2DD4BF] flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-[#0F2A4A] dark:text-white mb-2">
                  Courses and materials
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Browse department offerings, access lecture slides, download syllabus documents, and keep track of classroom announcements in real time.
                </p>
              </div>

              {/* Feature 2: Assignments and grades */}
              <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-[#0F2A4A]/50 border border-slate-200/80 dark:border-white/10 shadow-sm hover:shadow-md transition-all group">
                <div className="w-12 h-12 rounded-xl bg-teal-500/15 text-[#0B7D7C] dark:text-[#2DD4BF] flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                  <FileCheck2 className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-[#0F2A4A] dark:text-white mb-2">
                  Assignments and grades
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Submit lab reports and course tasks with automated version control. Receive transparent grade breakdowns and instructor rubric feedback.
                </p>
              </div>

              {/* Feature 3: Quizzes and progress */}
              <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-[#0F2A4A]/50 border border-slate-200/80 dark:border-white/10 shadow-sm hover:shadow-md transition-all group">
                <div className="w-12 h-12 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
                  <TrendingUp className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-[#0F2A4A] dark:text-white mb-2">
                  Quizzes and progress
                </h3>
                <p className="text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                  Participate in timed online quizzes, view instant answer analysis, and track cumulative semester progress with comprehensive visual analytics.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 4. SMALL FOOTER */}
      <footer className="border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0A1B33] py-6 sm:py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="relative w-7 h-9 shrink-0">
              <Image
                src="/images/ruet-logo.webp"
                alt="RUET Logo"
                fill
                className="object-contain"
              />
            </div>
            <div className="text-left">
              <p className="text-xs font-bold text-[#0F2A4A] dark:text-white">
                Rajshahi University of Engineering &amp; Technology
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Kazla, Rajshahi-6204, Bangladesh • RUET ELMS © 2026
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            <Link
              href="/login"
              className="hover:text-[#0B7D7C] dark:hover:text-[#2DD4BF] transition-colors"
            >
              Sign in
            </Link>
            <span>•</span>
            <Link
              href="/forgot-password"
              className="hover:text-[#0B7D7C] dark:hover:text-[#2DD4BF] transition-colors"
            >
              Forgot Password
            </Link>
            <span>•</span>
            <Link
              href="/dev/components"
              className="hover:text-[#0B7D7C] dark:hover:text-[#2DD4BF] transition-colors"
            >
              Design Showcase
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
