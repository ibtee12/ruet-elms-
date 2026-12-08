import { describe, it, expect, vi, beforeEach } from "vitest";
import { CourseOfferingStatus, QuizGradingMethod } from "@prisma/client";

const {
  mockGetStudentCoursesWithProgress,
  mockGetStudentRecentGrades,
  mockGetTeacherOfferings,
  mockGetTeacherWaitingForGrading,
  mockGetTeacherUpcomingDeadlines,
  mockEnrollmentFindMany,
  mockQuizFindMany,
  mockSubmissionFindMany,
  mockQuizAttemptFindMany,
  mockAssignmentFindMany,
  mockCourseOfferingFindMany,
} = vi.hoisted(() => ({
  mockGetStudentCoursesWithProgress: vi.fn(),
  mockGetStudentRecentGrades: vi.fn(),
  mockGetTeacherOfferings: vi.fn(),
  mockGetTeacherWaitingForGrading: vi.fn(),
  mockGetTeacherUpcomingDeadlines: vi.fn(),
  mockEnrollmentFindMany: vi.fn(),
  mockQuizFindMany: vi.fn(),
  mockSubmissionFindMany: vi.fn(),
  mockQuizAttemptFindMany: vi.fn(),
  mockAssignmentFindMany: vi.fn(),
  mockCourseOfferingFindMany: vi.fn(),
}));

vi.mock("@/services/dashboard", () => ({
  getStudentCoursesWithProgress: mockGetStudentCoursesWithProgress,
  getStudentRecentGrades: mockGetStudentRecentGrades,
  getTeacherOfferings: mockGetTeacherOfferings,
  getTeacherWaitingForGrading: mockGetTeacherWaitingForGrading,
  getTeacherUpcomingDeadlines: mockGetTeacherUpcomingDeadlines,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    enrollment: { findMany: mockEnrollmentFindMany },
    quiz: { findMany: mockQuizFindMany },
    submission: { findMany: mockSubmissionFindMany },
    quizAttempt: { findMany: mockQuizAttemptFindMany },
    assignment: { findMany: mockAssignmentFindMany },
    courseOffering: { findMany: mockCourseOfferingFindMany },
  },
}));

import {
  getStudentGlobalGradesData,
  getStudentGlobalQuizzesData,
  getTeacherGlobalHubData,
} from "@/services/global-hubs";

describe("T2b: Global Student & Teacher Hubs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getStudentGlobalQuizzesData", () => {
    it("queries only ACTIVE enrollments in PUBLISHED offerings and published=true quizzes", async () => {
      const now = new Date("2026-10-15T10:00:00.000Z");

      mockEnrollmentFindMany.mockResolvedValue([
        {
          section: {
            offering: {
              id: "off_pub_1",
              course: { code: "CSE 3205", title: "Software Engineering" },
            },
          },
        },
      ]);

      mockQuizFindMany.mockResolvedValue([
        {
          id: "q_open",
          offeringId: "off_pub_1",
          title: "Midterm Quiz",
          durationMin: 30,
          startAt: new Date("2026-10-15T09:00:00.000Z"),
          endAt: new Date("2026-10-15T12:00:00.000Z"),
          maxAttempts: 2,
          questions: [{ marks: 10 }, { marks: 10 }],
          attempts: [{ submittedAt: new Date("2026-10-15T09:30:00.000Z"), score: 18 }],
        },
        {
          id: "q_upcoming",
          offeringId: "off_pub_1",
          title: "Final Prep Quiz",
          durationMin: 20,
          startAt: new Date("2026-10-16T10:00:00.000Z"),
          endAt: new Date("2026-10-16T12:00:00.000Z"),
          maxAttempts: 1,
          questions: [{ marks: 10 }],
          attempts: [],
        },
        {
          id: "q_closed",
          offeringId: "off_pub_1",
          title: "Diagnostic Quiz",
          durationMin: 15,
          startAt: new Date("2026-10-10T09:00:00.000Z"),
          endAt: new Date("2026-10-10T10:00:00.000Z"),
          maxAttempts: 1,
          questions: [{ marks: 10 }],
          attempts: [{ submittedAt: null, score: null }],
        },
      ]);

      const data = await getStudentGlobalQuizzesData("student_1", now);

      expect(mockEnrollmentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            studentId: "student_1",
            status: "ACTIVE",
            section: {
              offering: {
                status: CourseOfferingStatus.PUBLISHED,
              },
            },
          },
        })
      );

      expect(mockQuizFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            offeringId: { in: ["off_pub_1"] },
            published: true,
          },
        })
      );

      expect(data.totalCount).toBe(3);
      expect(data.openCount).toBe(1);
      expect(data.upcomingCount).toBe(1);
      expect(data.closedCount).toBe(1);

      const openQuiz = data.quizzes.find((q) => q.id === "q_open");
      expect(openQuiz?.status).toBe("OPEN");
      expect(openQuiz?.bestScore).toBe(18);
      expect(openQuiz?.totalMarks).toBe(20);
      expect(openQuiz?.href).toBe("/courses/off_pub_1/quizzes/q_open");

      const closedQuiz = data.quizzes.find((q) => q.id === "q_closed");
      expect(closedQuiz?.hasInProgressAttempt).toBe(true);
      expect(closedQuiz?.bestScore).toBeNull();
    });

    it("returns empty summary when student has no active published enrollments", async () => {
      mockEnrollmentFindMany.mockResolvedValue([]);

      const data = await getStudentGlobalQuizzesData("student_no_courses");

      expect(data.totalCount).toBe(0);
      expect(data.quizzes).toEqual([]);
      expect(mockQuizFindMany).not.toHaveBeenCalled();
    });
  });

  describe("getStudentGlobalGradesData", () => {
    it("reuses dashboard services and computes per-course and overall percentages", async () => {
      mockGetStudentCoursesWithProgress.mockResolvedValue([
        {
          offeringId: "off_1",
          courseCode: "CSE 3205",
          courseTitle: "Software Engineering",
          term: "Even 2026",
          teachers: ["Dr. A. Rahman"],
          totalPublishedMaterials: 4,
          completedMaterials: 2,
          progressPercent: 50,
        },
        {
          offeringId: "off_2",
          courseCode: "CSE 3207",
          courseTitle: "Operating Systems",
          term: "Even 2026",
          teachers: ["Dr. B. Karim"],
          totalPublishedMaterials: 2,
          completedMaterials: 0,
          progressPercent: 0,
        },
      ]);
      mockGetStudentRecentGrades.mockResolvedValue([]);

      mockSubmissionFindMany.mockResolvedValue([
        {
          assignment: {
            offeringId: "off_1",
            maxMarks: 100,
            latePenaltyPercent: 10,
          },
          grade: { marks: 90 },
          versions: [{ isLate: true }], // 90 - 10 = 80%
        },
      ]);

      mockQuizAttemptFindMany.mockResolvedValue([
        {
          quizId: "quiz_1",
          score: 18,
          quiz: {
            offeringId: "off_1",
            gradingMethod: QuizGradingMethod.BEST,
            questions: [{ marks: 20 }],
          },
        },
      ]);

      const data = await getStudentGlobalGradesData("student_1");

      expect(mockGetStudentCoursesWithProgress).toHaveBeenCalledWith("student_1");
      expect(mockGetStudentRecentGrades).toHaveBeenCalledWith("student_1", 20);
      expect(data.totalCourses).toBe(2);
      expect(data.totalGradedAssignments).toBe(1);
      expect(data.totalCompletedQuizzes).toBe(1);

      const off1 = data.courses.find((c) => c.offeringId === "off_1");
      expect(off1?.assignmentAvgPercent).toBe(80);
      expect(off1?.quizAvgPercent).toBe(90);
      expect(off1?.overallPercent).toBe(85);

      const off2 = data.courses.find((c) => c.offeringId === "off_2");
      expect(off2?.overallPercent).toBeNull();
      expect(data.overallAveragePercent).toBe(85);
    });
  });

  describe("getTeacherGlobalHubData", () => {
    it("scopes standard teachers strictly to assigned offerings from dashboard services", async () => {
      mockGetTeacherOfferings.mockResolvedValue([
        {
          id: "off_assigned",
          courseCode: "CSE 3205",
          courseTitle: "Software Engineering",
          term: "Even",
          academicYear: "2026",
          status: CourseOfferingStatus.PUBLISHED,
          role: "INSTRUCTOR",
          enrolledStudentsCount: 60,
        },
      ]);
      mockGetTeacherWaitingForGrading.mockResolvedValue([
        {
          assignmentId: "a1",
          offeringId: "off_assigned",
          courseCode: "CSE 3205",
          assignmentTitle: "Lab 1",
          ungradedCount: 4,
          totalSubmissionsCount: 20,
        },
      ]);
      mockGetTeacherUpcomingDeadlines.mockResolvedValue([]);

      mockAssignmentFindMany.mockResolvedValue([
        { offeringId: "off_assigned", published: true },
        { offeringId: "off_assigned", published: false },
      ]);
      mockQuizFindMany.mockResolvedValue([
        {
          offeringId: "off_assigned",
          published: true,
          startAt: new Date(Date.now() - 60000),
          endAt: new Date(Date.now() + 60000),
        },
      ]);

      const data = await getTeacherGlobalHubData("teacher_1", false);

      expect(mockGetTeacherOfferings).toHaveBeenCalledWith("teacher_1");
      expect(mockGetTeacherWaitingForGrading).toHaveBeenCalledWith("teacher_1");
      expect(mockCourseOfferingFindMany).not.toHaveBeenCalled();

      expect(data.totals.offeringsCount).toBe(1);
      expect(data.totals.assignmentsCount).toBe(2);
      expect(data.totals.quizzesCount).toBe(1);
      expect(data.totals.openQuizzesCount).toBe(1);
      expect(data.totals.ungradedCount).toBe(4);
      expect(data.offerings[0].publishedAssignmentCount).toBe(1);
    });

    it("allows SUPER_ADMIN to view all offerings", async () => {
      mockCourseOfferingFindMany.mockResolvedValue([
        {
          id: "off_1",
          term: "Even",
          academicYear: "2026",
          status: CourseOfferingStatus.DRAFT,
          course: { code: "EEE 2101", title: "Circuits" },
          sections: [{ _count: { enrollments: 30 } }],
        },
      ]);
      mockAssignmentFindMany
        .mockResolvedValueOnce([]) // ungradedAssignments in getAllOfferingsForSuperAdmin
        .mockResolvedValueOnce([]) // upcomingRaw in getAllOfferingsForSuperAdmin
        .mockResolvedValueOnce([]); // per-offering assignment counts
      mockQuizFindMany.mockResolvedValue([]);

      const data = await getTeacherGlobalHubData("super_admin_1", true);

      expect(mockCourseOfferingFindMany).toHaveBeenCalledTimes(1);
      expect(mockGetTeacherOfferings).not.toHaveBeenCalled();
      expect(data.offerings).toHaveLength(1);
      expect(data.offerings[0].role).toBe("SUPER_ADMIN");
    });
  });
});
