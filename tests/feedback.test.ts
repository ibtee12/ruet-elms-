import { describe, it, expect, vi, beforeEach } from "vitest";
import { CourseOfferingStatus, Role } from "@prisma/client";
import { ForbiddenError, ValidationError } from "@/lib/auth/errors";

const {
  mockAssertEnrolled,
  mockAssertAnalyticsAccess,
  mockFormFindUnique,
  mockSubmissionFindUnique,
  mockSubmissionCreate,
  mockResponseCreate,
  mockCourseOfferingFindUnique,
  mockTransaction,
} = vi.hoisted(() => {
  const submissionFindUnique = vi.fn();
  const submissionCreate = vi.fn();
  const responseCreate = vi.fn();
  const tx = {
    courseFeedbackSubmission: {
      findUnique: submissionFindUnique,
      create: submissionCreate,
    },
    courseFeedbackResponse: {
      create: responseCreate,
    },
  };
  return {
    mockAssertEnrolled: vi.fn(),
    mockAssertAnalyticsAccess: vi.fn(),
    mockFormFindUnique: vi.fn(),
    mockSubmissionFindUnique: submissionFindUnique,
    mockSubmissionCreate: submissionCreate,
    mockResponseCreate: responseCreate,
    mockCourseOfferingFindUnique: vi.fn(),
    mockTransaction: vi.fn(async (cb: (txArg: typeof tx) => Promise<unknown>) =>
      cb(tx)
    ),
  };
});

vi.mock("@/lib/auth/guards", () => ({
  assertEnrolled: mockAssertEnrolled,
  assertAnalyticsAccess: mockAssertAnalyticsAccess,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    courseFeedbackForm: {
      findUnique: mockFormFindUnique,
    },
    courseFeedbackSubmission: {
      findUnique: mockSubmissionFindUnique,
    },
    courseOffering: {
      findUnique: mockCourseOfferingFindUnique,
    },
    $transaction: mockTransaction,
  },
}));

import {
  saveFeedbackFormSchema,
  submitCourseFeedbackSchema,
} from "@/lib/validations/feedback";
import {
  aggregateFeedbackResponses,
  submitAnonymousFeedback,
  getTeacherFeedbackSummary,
} from "@/services/feedback";

describe("T7: Anonymous Course Feedback System (v1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Zod Validation", () => {
    it("enforces 1..5 ratings and form threshold bounds", () => {
      expect(
        submitCourseFeedbackSchema.safeParse({
          offeringId: "off_1",
          overallRating: 5,
          contentRating: 4,
          teachingRating: 5,
          workloadRating: 3,
          comment: "Great course!",
        }).success
      ).toBe(true);

      expect(
        submitCourseFeedbackSchema.safeParse({
          offeringId: "off_1",
          overallRating: 0,
          contentRating: 4,
          teachingRating: 5,
          workloadRating: 3,
        }).success
      ).toBe(false);

      expect(
        saveFeedbackFormSchema.safeParse({
          offeringId: "off_1",
          title: "Course Eval",
          minResponsesToShowComments: 25,
        }).success
      ).toBe(false);
    });
  });

  describe("aggregateFeedbackResponses & Comment Masking", () => {
    it("masks comments when responseCount < minResponsesToShowComments", () => {
      const masked = aggregateFeedbackResponses(
        [
          {
            overallRating: 5,
            contentRating: 4,
            teachingRating: 5,
            workloadRating: 4,
            comment: "Secret comment 1",
          },
          {
            overallRating: 4,
            contentRating: 4,
            teachingRating: 4,
            workloadRating: 3,
            comment: "Secret comment 2",
          },
        ],
        3
      );

      expect(masked.responseCount).toBe(2);
      expect(masked.overallAvg).toBe(4.5);
      expect(masked.commentsMasked).toBe(true);
      expect(masked.comments).toEqual([]);
    });

    it("reveals trimmed comments once responseCount >= minResponsesToShowComments", () => {
      const visible = aggregateFeedbackResponses(
        [
          {
            overallRating: 5,
            contentRating: 5,
            teachingRating: 5,
            workloadRating: 4,
            comment: "  Very well structured!  ",
          },
          {
            overallRating: 4,
            contentRating: 4,
            teachingRating: 4,
            workloadRating: 4,
            comment: "",
          },
          {
            overallRating: 3,
            contentRating: 4,
            teachingRating: 4,
            workloadRating: 3,
            comment: "More lab examples please.",
          },
        ],
        3
      );

      expect(visible.responseCount).toBe(3);
      expect(visible.commentsMasked).toBe(false);
      expect(visible.comments).toEqual([
        "Very well structured!",
        "More lab examples please.",
      ]);
    });
  });

  describe("submitAnonymousFeedback", () => {
    it("enforces enrollment guard", async () => {
      mockAssertEnrolled.mockRejectedValueOnce(
        new ForbiddenError("Not enrolled.")
      );

      await expect(
        submitAnonymousFeedback("off_1", "stu_outsider", {
          overallRating: 5,
          contentRating: 5,
          teachingRating: 5,
          workloadRating: 5,
        })
      ).rejects.toThrow(ForbiddenError);
      expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("rejects submission when feedback form is missing or closed", async () => {
      mockAssertEnrolled.mockResolvedValue({ id: "enr_1" });
      mockFormFindUnique.mockResolvedValueOnce({ id: "form_1", isOpen: false });

      await expect(
        submitAnonymousFeedback("off_1", "stu_1", {
          overallRating: 5,
          contentRating: 4,
          teachingRating: 5,
          workloadRating: 4,
        })
      ).rejects.toThrow(ValidationError);
      expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("rejects duplicate submission by the same student", async () => {
      mockAssertEnrolled.mockResolvedValue({ id: "enr_1" });
      mockFormFindUnique.mockResolvedValueOnce({ id: "form_1", isOpen: true });
      mockSubmissionFindUnique.mockResolvedValueOnce({ id: "sub_existing" });

      await expect(
        submitAnonymousFeedback("off_1", "stu_1", {
          overallRating: 5,
          contentRating: 5,
          teachingRating: 5,
          workloadRating: 5,
        })
      ).rejects.toThrow(ValidationError);
      expect(mockResponseCreate).not.toHaveBeenCalled();
    });

    it("stores CourseFeedbackResponse with ZERO studentId or userId", async () => {
      mockAssertEnrolled.mockResolvedValue({ id: "enr_1" });
      mockFormFindUnique.mockResolvedValueOnce({ id: "form_1", isOpen: true });
      mockSubmissionFindUnique.mockResolvedValueOnce(null);

      await submitAnonymousFeedback("off_1", "stu_1", {
        overallRating: 5,
        contentRating: 4,
        teachingRating: 5,
        workloadRating: 4,
        comment: "Enjoyed the lectures.",
      });

      expect(mockSubmissionCreate).toHaveBeenCalledWith({
        data: {
          formId: "form_1",
          studentId: "stu_1",
        },
      });

      expect(mockResponseCreate).toHaveBeenCalledTimes(1);
      const responsePayload = mockResponseCreate.mock.calls[0][0].data;
      expect(responsePayload).toEqual({
        formId: "form_1",
        overallRating: 5,
        contentRating: 4,
        teachingRating: 5,
        workloadRating: 4,
        comment: "Enjoyed the lectures.",
      });
      expect("studentId" in responsePayload).toBe(false);
      expect("userId" in responsePayload).toBe(false);
      expect("submissionId" in responsePayload).toBe(false);
    });
  });

  describe("getTeacherFeedbackSummary", () => {
    it("enforces assertAnalyticsAccess and masks comments below threshold", async () => {
      mockAssertAnalyticsAccess.mockRejectedValueOnce(
        new ForbiddenError("Forbidden.")
      );
      await expect(
        getTeacherFeedbackSummary("off_1", { id: "stu_1", role: Role.STUDENT })
      ).rejects.toThrow(ForbiddenError);

      mockAssertAnalyticsAccess.mockResolvedValueOnce(undefined);
      mockCourseOfferingFindUnique.mockResolvedValueOnce({
        id: "off_1",
        status: CourseOfferingStatus.PUBLISHED,
        sections: [{ _count: { enrollments: 20 } }],
        feedbackForm: {
          title: "End-of-Term Eval",
          description: null,
          isOpen: true,
          minResponsesToShowComments: 3,
          responses: [
            {
              overallRating: 5,
              contentRating: 4,
              teachingRating: 5,
              workloadRating: 4,
              comment: "Still masked",
            },
          ],
        },
      });

      const summary = await getTeacherFeedbackSummary("off_1", {
        id: "teacher_1",
        role: Role.TEACHER,
      });

      expect(summary.enrolledCount).toBe(20);
      expect(summary.responseRate).toBe(5);
      expect(summary.summary.commentsMasked).toBe(true);
      expect(summary.summary.comments).toEqual([]);
    });
  });
});
