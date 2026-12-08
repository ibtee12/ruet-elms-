import { prisma } from "@/lib/prisma";
import { CourseOfferingStatus, QuizGradingMethod } from "@prisma/client";
import {
  getStudentCoursesWithProgress,
  getStudentRecentGrades,
  getTeacherOfferings,
  getTeacherWaitingForGrading,
  getTeacherUpcomingDeadlines,
  StudentRecentGradeItem,
  TeacherOfferingSummaryItem,
  TeacherUngradedSubmissionItem,
  TeacherUpcomingDeadlineItem,
} from "@/services/dashboard";
import { computeQuizStatus } from "@/services/quizzes";
import { calcFinalMarks } from "@/lib/grading";

// ---------------------------------------------------------------------------
// Student Global Grades Hub
// ---------------------------------------------------------------------------

export interface StudentCourseGradeSummary {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  term: string;
  teachers: string[];
  progressPercent: number;
  gradedAssignmentsCount: number;
  assignmentAvgPercent: number | null;
  completedQuizzesCount: number;
  quizAvgPercent: number | null;
  overallPercent: number | null;
}

export interface StudentGlobalGradesData {
  totalCourses: number;
  totalGradedAssignments: number;
  totalCompletedQuizzes: number;
  overallAveragePercent: number | null;
  courses: StudentCourseGradeSummary[];
  recentGrades: StudentRecentGradeItem[];
}

function aggregateQuizScoreByMethod(
  scores: number[],
  method: QuizGradingMethod
): number | null {
  if (scores.length === 0) return null;
  if (method === "LATEST") return scores[scores.length - 1];
  if (method === "AVERAGE") {
    return scores.reduce((sum, s) => sum + s, 0) / scores.length;
  }
  return Math.max(...scores);
}

/**
 * Aggregates cross-offering student grade summaries by reusing dashboard services
 * and querying graded assignment/quiz percentages across enrolled PUBLISHED offerings.
 */
export async function getStudentGlobalGradesData(
  studentId: string
): Promise<StudentGlobalGradesData> {
  const [coursesWithProgress, recentGrades] = await Promise.all([
    getStudentCoursesWithProgress(studentId),
    getStudentRecentGrades(studentId, 20),
  ]);

  const offeringIds = coursesWithProgress.map((c) => c.offeringId);

  if (offeringIds.length === 0) {
    return {
      totalCourses: 0,
      totalGradedAssignments: 0,
      totalCompletedQuizzes: 0,
      overallAveragePercent: null,
      courses: [],
      recentGrades,
    };
  }

  const [gradedSubmissions, submittedAttempts] = await Promise.all([
    prisma.submission.findMany({
      where: {
        studentId,
        grade: { isNot: null },
        assignment: {
          offeringId: { in: offeringIds },
          published: true,
        },
      },
      select: {
        assignment: {
          select: {
            offeringId: true,
            maxMarks: true,
            latePenaltyPercent: true,
          },
        },
        grade: {
          select: { marks: true },
        },
        versions: {
          orderBy: { versionNo: "desc" },
          take: 1,
          select: { isLate: true },
        },
      },
    }),
    prisma.quizAttempt.findMany({
      where: {
        studentId,
        submittedAt: { not: null },
        quiz: {
          offeringId: { in: offeringIds },
          published: true,
        },
      },
      orderBy: { submittedAt: "asc" },
      select: {
        quizId: true,
        score: true,
        quiz: {
          select: {
            offeringId: true,
            gradingMethod: true,
            questions: { select: { marks: true } },
          },
        },
      },
    }),
  ]);

  // Group assignment percentages by offeringId
  const assignmentPercentsByOffering = new Map<string, number[]>();
  for (const sub of gradedSubmissions) {
    if (!sub.grade) continue;
    const maxMarks = Number(sub.assignment.maxMarks) || 0;
    if (maxMarks <= 0) continue;

    const finalMarks = calcFinalMarks(
      Number(sub.grade.marks),
      maxMarks,
      sub.versions[0]?.isLate ?? false,
      sub.assignment.latePenaltyPercent
    );
    const pct = Math.min(100, Math.max(0, (finalMarks / maxMarks) * 100));
    const list = assignmentPercentsByOffering.get(sub.assignment.offeringId) ?? [];
    list.push(pct);
    assignmentPercentsByOffering.set(sub.assignment.offeringId, list);
  }

  // Group submitted quiz attempts per quizId first so BEST/LATEST/AVERAGE is respected
  const quizAttemptsMap = new Map<
    string,
    {
      offeringId: string;
      method: QuizGradingMethod;
      maxMarks: number;
      scores: number[];
    }
  >();

  for (const att of submittedAttempts) {
    const maxMarks = att.quiz.questions.reduce(
      (sum, q) => sum + (Number(q.marks) || 0),
      0
    );
    if (maxMarks <= 0 || att.score === null) continue;

    const existing = quizAttemptsMap.get(att.quizId) ?? {
      offeringId: att.quiz.offeringId,
      method: att.quiz.gradingMethod,
      maxMarks,
      scores: [],
    };
    existing.scores.push(Number(att.score));
    quizAttemptsMap.set(att.quizId, existing);
  }

  const quizPercentsByOffering = new Map<string, number[]>();
  for (const qEntry of quizAttemptsMap.values()) {
    const effective = aggregateQuizScoreByMethod(qEntry.scores, qEntry.method);
    if (effective === null) continue;
    const pct = Math.min(100, Math.max(0, (effective / qEntry.maxMarks) * 100));
    const list = quizPercentsByOffering.get(qEntry.offeringId) ?? [];
    list.push(pct);
    quizPercentsByOffering.set(qEntry.offeringId, list);
  }

  let totalGradedAssignments = 0;
  let totalCompletedQuizzes = 0;
  const courseOverallPcts: number[] = [];

  const courses: StudentCourseGradeSummary[] = coursesWithProgress.map((c) => {
    const assignPcts = assignmentPercentsByOffering.get(c.offeringId) ?? [];
    const quizPcts = quizPercentsByOffering.get(c.offeringId) ?? [];

    totalGradedAssignments += assignPcts.length;
    totalCompletedQuizzes += quizPcts.length;

    const assignmentAvgPercent =
      assignPcts.length > 0
        ? Math.round(
            (assignPcts.reduce((a, b) => a + b, 0) / assignPcts.length) * 10
          ) / 10
        : null;

    const quizAvgPercent =
      quizPcts.length > 0
        ? Math.round(
            (quizPcts.reduce((a, b) => a + b, 0) / quizPcts.length) * 10
          ) / 10
        : null;

    const combined = [...assignPcts, ...quizPcts];
    const overallPercent =
      combined.length > 0
        ? Math.round(
            (combined.reduce((a, b) => a + b, 0) / combined.length) * 10
          ) / 10
        : null;

    if (overallPercent !== null) {
      courseOverallPcts.push(overallPercent);
    }

    return {
      offeringId: c.offeringId,
      courseCode: c.courseCode,
      courseTitle: c.courseTitle,
      term: c.term,
      teachers: c.teachers,
      progressPercent: c.progressPercent,
      gradedAssignmentsCount: assignPcts.length,
      assignmentAvgPercent,
      completedQuizzesCount: quizPcts.length,
      quizAvgPercent,
      overallPercent,
    };
  });

  const overallAveragePercent =
    courseOverallPcts.length > 0
      ? Math.round(
          (courseOverallPcts.reduce((a, b) => a + b, 0) /
            courseOverallPcts.length) *
            10
        ) / 10
      : null;

  return {
    totalCourses: courses.length,
    totalGradedAssignments,
    totalCompletedQuizzes,
    overallAveragePercent,
    courses,
    recentGrades,
  };
}

// ---------------------------------------------------------------------------
// Student Global Quizzes Hub
// ---------------------------------------------------------------------------

export type StudentGlobalQuizStatus = "UPCOMING" | "OPEN" | "CLOSED";

export interface StudentGlobalQuizItem {
  id: string;
  offeringId: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  durationMin: number;
  startAt: Date;
  endAt: Date;
  status: StudentGlobalQuizStatus;
  maxAttempts: number;
  attemptsUsed: number;
  hasInProgressAttempt: boolean;
  totalMarks: number;
  bestScore: number | null;
  href: string;
}

export interface StudentGlobalQuizzesData {
  totalCount: number;
  openCount: number;
  upcomingCount: number;
  closedCount: number;
  courses: Array<{ offeringId: string; courseCode: string; courseTitle: string }>;
  quizzes: StudentGlobalQuizItem[];
}

/**
 * Fetches published quizzes across all actively enrolled PUBLISHED offerings.
 */
export async function getStudentGlobalQuizzesData(
  studentId: string,
  now: Date = new Date()
): Promise<StudentGlobalQuizzesData> {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      studentId,
      status: "ACTIVE",
      section: {
        offering: {
          status: CourseOfferingStatus.PUBLISHED,
        },
      },
    },
    select: {
      section: {
        select: {
          offering: {
            select: {
              id: true,
              course: {
                select: { code: true, title: true },
              },
            },
          },
        },
      },
    },
  });

  const courseMap = new Map<
    string,
    { offeringId: string; courseCode: string; courseTitle: string }
  >();
  for (const enr of enrollments) {
    const off = enr.section.offering;
    if (!courseMap.has(off.id)) {
      courseMap.set(off.id, {
        offeringId: off.id,
        courseCode: off.course.code,
        courseTitle: off.course.title,
      });
    }
  }

  const offeringIds = Array.from(courseMap.keys());
  if (offeringIds.length === 0) {
    return {
      totalCount: 0,
      openCount: 0,
      upcomingCount: 0,
      closedCount: 0,
      courses: [],
      quizzes: [],
    };
  }

  const rawQuizzes = await prisma.quiz.findMany({
    where: {
      offeringId: { in: offeringIds },
      published: true,
    },
    orderBy: [{ endAt: "asc" }, { startAt: "asc" }],
    select: {
      id: true,
      offeringId: true,
      title: true,
      durationMin: true,
      startAt: true,
      endAt: true,
      maxAttempts: true,
      questions: {
        select: { marks: true },
      },
      attempts: {
        where: { studentId },
        select: {
          submittedAt: true,
          score: true,
        },
      },
    },
  });

  let openCount = 0;
  let upcomingCount = 0;
  let closedCount = 0;

  const quizzes: StudentGlobalQuizItem[] = rawQuizzes.map((q) => {
    const rawStatus = computeQuizStatus(true, q.startAt, q.endAt, now);
    const status: StudentGlobalQuizStatus =
      rawStatus === "SCHEDULED"
        ? "UPCOMING"
        : rawStatus === "OPEN"
          ? "OPEN"
          : "CLOSED";

    if (status === "OPEN") openCount++;
    else if (status === "UPCOMING") upcomingCount++;
    else closedCount++;

    const courseInfo = courseMap.get(q.offeringId)!;
    const totalMarks = q.questions.reduce(
      (sum, item) => sum + (Number(item.marks) || 0),
      0
    );
    const submittedScores = q.attempts
      .filter((a) => a.submittedAt !== null && a.score !== null)
      .map((a) => Number(a.score));

    const bestScore =
      submittedScores.length > 0 ? Math.max(...submittedScores) : null;
    const hasInProgressAttempt = q.attempts.some((a) => a.submittedAt === null);

    return {
      id: q.id,
      offeringId: q.offeringId,
      courseCode: courseInfo.courseCode,
      courseTitle: courseInfo.courseTitle,
      title: q.title,
      durationMin: q.durationMin,
      startAt: q.startAt,
      endAt: q.endAt,
      status,
      maxAttempts: q.maxAttempts,
      attemptsUsed: q.attempts.length,
      hasInProgressAttempt,
      totalMarks,
      bestScore,
      href: `/courses/${q.offeringId}/quizzes/${q.id}`,
    };
  });

  return {
    totalCount: quizzes.length,
    openCount,
    upcomingCount,
    closedCount,
    courses: Array.from(courseMap.values()).sort((a, b) =>
      a.courseCode.localeCompare(b.courseCode)
    ),
    quizzes,
  };
}

// ---------------------------------------------------------------------------
// Teacher Global Hubs (Assignments, Quizzes, Gradebook)
// ---------------------------------------------------------------------------

export interface TeacherHubOfferingItem extends TeacherOfferingSummaryItem {
  assignmentCount: number;
  publishedAssignmentCount: number;
  quizCount: number;
  publishedQuizCount: number;
  openQuizCount: number;
  ungradedSubmissionsCount: number;
}

export interface TeacherGlobalHubData {
  offerings: TeacherHubOfferingItem[];
  waitingForGrading: TeacherUngradedSubmissionItem[];
  upcomingDeadlines: TeacherUpcomingDeadlineItem[];
  totals: {
    offeringsCount: number;
    assignmentsCount: number;
    quizzesCount: number;
    openQuizzesCount: number;
    ungradedCount: number;
    studentsCount: number;
  };
}

async function getAllOfferingsForSuperAdmin(): Promise<{
  offerings: TeacherOfferingSummaryItem[];
  waitingForGrading: TeacherUngradedSubmissionItem[];
  upcomingDeadlines: TeacherUpcomingDeadlineItem[];
}> {
  const now = new Date();
  const rawOfferings = await prisma.courseOffering.findMany({
    include: {
      course: { select: { code: true, title: true } },
      sections: {
        include: {
          _count: {
            select: { enrollments: { where: { status: "ACTIVE" } } },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const offerings: TeacherOfferingSummaryItem[] = rawOfferings.map((off) => ({
    id: off.id,
    courseCode: off.course.code,
    courseTitle: off.course.title,
    term: off.term,
    academicYear: off.academicYear,
    status: off.status,
    role: "SUPER_ADMIN",
    enrolledStudentsCount: off.sections.reduce(
      (sum, s) => sum + s._count.enrollments,
      0
    ),
  }));

  if (offerings.length === 0) {
    return { offerings, waitingForGrading: [], upcomingDeadlines: [] };
  }

  const enrollmentMap = new Map(
    offerings.map((o) => [o.id, o.enrolledStudentsCount])
  );

  const [ungradedAssignments, upcomingRaw] = await Promise.all([
    prisma.assignment.findMany({
      where: {
        published: true,
        submissions: {
          some: {
            status: { in: ["SUBMITTED", "LATE"] },
            grade: null,
          },
        },
      },
      select: {
        id: true,
        offeringId: true,
        title: true,
        offering: { select: { course: { select: { code: true } } } },
        submissions: {
          select: {
            status: true,
            grade: { select: { id: true } },
          },
        },
      },
    }),
    prisma.assignment.findMany({
      where: {
        published: true,
        deadline: { gt: now },
      },
      select: {
        id: true,
        offeringId: true,
        title: true,
        deadline: true,
        offering: { select: { course: { select: { code: true } } } },
        _count: { select: { submissions: true } },
      },
      orderBy: { deadline: "asc" },
      take: 8,
    }),
  ]);

  const waitingForGrading: TeacherUngradedSubmissionItem[] = [];
  for (const a of ungradedAssignments) {
    const ungradedCount = a.submissions.filter(
      (s) => (s.status === "SUBMITTED" || s.status === "LATE") && !s.grade
    ).length;
    if (ungradedCount > 0) {
      waitingForGrading.push({
        assignmentId: a.id,
        offeringId: a.offeringId,
        courseCode: a.offering.course.code,
        assignmentTitle: a.title,
        ungradedCount,
        totalSubmissionsCount: a.submissions.length,
      });
    }
  }

  const upcomingDeadlines: TeacherUpcomingDeadlineItem[] = upcomingRaw.map(
    (a) => ({
      assignmentId: a.id,
      offeringId: a.offeringId,
      courseCode: a.offering.course.code,
      assignmentTitle: a.title,
      deadline: a.deadline,
      submittedCount: a._count.submissions,
      enrolledCount: enrollmentMap.get(a.offeringId) ?? 0,
    })
  );

  return { offerings, waitingForGrading, upcomingDeadlines };
}

/**
 * Aggregates cross-offering teacher hub data by reusing dashboard services
 * and fetching lightweight per-offering assignment and quiz counts.
 */
export async function getTeacherGlobalHubData(
  teacherId: string,
  isSuperAdmin: boolean
): Promise<TeacherGlobalHubData> {
  const baseData = isSuperAdmin
    ? await getAllOfferingsForSuperAdmin()
    : await (async () => {
        const [offerings, waitingForGrading, upcomingDeadlines] =
          await Promise.all([
            getTeacherOfferings(teacherId),
            getTeacherWaitingForGrading(teacherId),
            getTeacherUpcomingDeadlines(teacherId, 8),
          ]);
        return { offerings, waitingForGrading, upcomingDeadlines };
      })();

  const offeringIds = baseData.offerings.map((o) => o.id);
  if (offeringIds.length === 0) {
    return {
      offerings: [],
      waitingForGrading: [],
      upcomingDeadlines: [],
      totals: {
        offeringsCount: 0,
        assignmentsCount: 0,
        quizzesCount: 0,
        openQuizzesCount: 0,
        ungradedCount: 0,
        studentsCount: 0,
      },
    };
  }

  const now = new Date();
  const [assignments, quizzes] = await Promise.all([
    prisma.assignment.findMany({
      where: { offeringId: { in: offeringIds } },
      select: { offeringId: true, published: true },
    }),
    prisma.quiz.findMany({
      where: { offeringId: { in: offeringIds } },
      select: {
        offeringId: true,
        published: true,
        startAt: true,
        endAt: true,
      },
    }),
  ]);

  const assignMap = new Map<string, { total: number; published: number }>();
  for (const a of assignments) {
    const entry = assignMap.get(a.offeringId) ?? { total: 0, published: 0 };
    entry.total++;
    if (a.published) entry.published++;
    assignMap.set(a.offeringId, entry);
  }

  const quizMap = new Map<
    string,
    { total: number; published: number; open: number }
  >();
  for (const q of quizzes) {
    const entry = quizMap.get(q.offeringId) ?? {
      total: 0,
      published: 0,
      open: 0,
    };
    entry.total++;
    if (q.published) {
      entry.published++;
      if (computeQuizStatus(true, q.startAt, q.endAt, now) === "OPEN") {
        entry.open++;
      }
    }
    quizMap.set(q.offeringId, entry);
  }

  const ungradedByOffering = new Map<string, number>();
  for (const item of baseData.waitingForGrading) {
    ungradedByOffering.set(
      item.offeringId,
      (ungradedByOffering.get(item.offeringId) ?? 0) + item.ungradedCount
    );
  }

  let assignmentsCount = 0;
  let quizzesCount = 0;
  let openQuizzesCount = 0;
  let ungradedCount = 0;
  let studentsCount = 0;

  const offerings: TeacherHubOfferingItem[] = baseData.offerings.map((o) => {
    const aStats = assignMap.get(o.id) ?? { total: 0, published: 0 };
    const qStats = quizMap.get(o.id) ?? { total: 0, published: 0, open: 0 };
    const pendingGrading = ungradedByOffering.get(o.id) ?? 0;

    assignmentsCount += aStats.total;
    quizzesCount += qStats.total;
    openQuizzesCount += qStats.open;
    ungradedCount += pendingGrading;
    studentsCount += o.enrolledStudentsCount;

    return {
      ...o,
      assignmentCount: aStats.total,
      publishedAssignmentCount: aStats.published,
      quizCount: qStats.total,
      publishedQuizCount: qStats.published,
      openQuizCount: qStats.open,
      ungradedSubmissionsCount: pendingGrading,
    };
  });

  return {
    offerings,
    waitingForGrading: baseData.waitingForGrading,
    upcomingDeadlines: baseData.upcomingDeadlines,
    totals: {
      offeringsCount: offerings.length,
      assignmentsCount,
      quizzesCount,
      openQuizzesCount,
      ungradedCount,
      studentsCount,
    },
  };
}
