import { CourseOfferingStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NotFoundError, ValidationError } from "@/lib/auth/errors";
import { assertAnalyticsAccess, assertEnrolled } from "@/lib/auth/guards";

export interface FeedbackResponseRowInput {
  overallRating: number;
  contentRating: number;
  teachingRating: number;
  workloadRating: number;
  comment: string | null;
}

export interface FeedbackAggregateSummary {
  responseCount: number;
  overallAvg: number | null;
  contentAvg: number | null;
  teachingAvg: number | null;
  workloadAvg: number | null;
  commentsMasked: boolean;
  comments: string[];
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Pure aggregation helper for anonymous course feedback responses.
 * Masks text comments whenever responseCount < minResponsesToShowComments.
 */
export function aggregateFeedbackResponses(
  responses: FeedbackResponseRowInput[],
  minResponsesToShowComments: number
): FeedbackAggregateSummary {
  const responseCount = responses.length;
  const commentsMasked = responseCount < minResponsesToShowComments;

  if (responseCount === 0) {
    return {
      responseCount: 0,
      overallAvg: null,
      contentAvg: null,
      teachingAvg: null,
      workloadAvg: null,
      commentsMasked,
      comments: [],
    };
  }

  let overallSum = 0;
  let contentSum = 0;
  let teachingSum = 0;
  let workloadSum = 0;
  const comments: string[] = [];

  for (const r of responses) {
    overallSum += r.overallRating;
    contentSum += r.contentRating;
    teachingSum += r.teachingRating;
    workloadSum += r.workloadRating;
    if (!commentsMasked && r.comment && r.comment.trim().length > 0) {
      comments.push(r.comment.trim());
    }
  }

  return {
    responseCount,
    overallAvg: round1(overallSum / responseCount),
    contentAvg: round1(contentSum / responseCount),
    teachingAvg: round1(teachingSum / responseCount),
    workloadAvg: round1(workloadSum / responseCount),
    commentsMasked,
    comments,
  };
}

export interface StudentFeedbackStatusData {
  offeringId: string;
  isOpen: boolean;
  formTitle: string;
  formDescription: string | null;
  hasSubmitted: boolean;
}

/**
 * Returns feedback form availability and submission status for an enrolled student.
 */
export async function getStudentFeedbackStatus(
  offeringId: string,
  studentId: string
): Promise<StudentFeedbackStatusData> {
  await assertEnrolled(studentId, offeringId);

  const form = await prisma.courseFeedbackForm.findUnique({
    where: { offeringId },
    select: {
      id: true,
      title: true,
      description: true,
      isOpen: true,
    },
  });

  if (!form) {
    return {
      offeringId,
      isOpen: false,
      formTitle: "End-of-Term Course Evaluation",
      formDescription: null,
      hasSubmitted: false,
    };
  }

  const existingSubmission = await prisma.courseFeedbackSubmission.findUnique({
    where: {
      formId_studentId: {
        formId: form.id,
        studentId,
      },
    },
    select: { id: true },
  });

  return {
    offeringId,
    isOpen: form.isOpen,
    formTitle: form.title,
    formDescription: form.description,
    hasSubmitted: Boolean(existingSubmission),
  };
}

/**
 * Submits strictly anonymous feedback:
 * - CourseFeedbackSubmission tracks duplicate prevention ONLY
 * - CourseFeedbackResponse has NO studentId or submissionId link
 */
export async function submitAnonymousFeedback(
  offeringId: string,
  studentId: string,
  input: {
    overallRating: number;
    contentRating: number;
    teachingRating: number;
    workloadRating: number;
    comment?: string;
  }
): Promise<void> {
  await assertEnrolled(studentId, offeringId);

  const form = await prisma.courseFeedbackForm.findUnique({
    where: { offeringId },
    select: { id: true, isOpen: true },
  });

  if (!form || !form.isOpen) {
    throw new ValidationError(
      "Course feedback is currently closed for this offering."
    );
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.courseFeedbackSubmission.findUnique({
      where: {
        formId_studentId: {
          formId: form.id,
          studentId,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ValidationError(
        "You have already submitted feedback for this course."
      );
    }

    await tx.courseFeedbackSubmission.create({
      data: {
        formId: form.id,
        studentId,
      },
    });

    await tx.courseFeedbackResponse.create({
      data: {
        formId: form.id,
        overallRating: input.overallRating,
        contentRating: input.contentRating,
        teachingRating: input.teachingRating,
        workloadRating: input.workloadRating,
        comment: input.comment?.trim() || null,
      },
    });
  });
}

export interface TeacherFeedbackSummaryData {
  offeringId: string;
  isArchived: boolean;
  formTitle: string;
  formDescription: string | null;
  isOpen: boolean;
  minResponsesToShowComments: number;
  enrolledCount: number;
  responseRate: number;
  summary: FeedbackAggregateSummary;
}

/**
 * Loads aggregated anonymous course feedback for instructors, TAs, Dept Admins, and Super Admins.
 */
export async function getTeacherFeedbackSummary(
  offeringId: string,
  caller: { id: string; role: Role }
): Promise<TeacherFeedbackSummaryData> {
  await assertAnalyticsAccess(caller, offeringId);

  const offering = await prisma.courseOffering.findUnique({
    where: { id: offeringId },
    select: {
      id: true,
      status: true,
      sections: {
        select: {
          _count: {
            select: {
              enrollments: { where: { status: "ACTIVE" } },
            },
          },
        },
      },
      feedbackForm: {
        include: {
          responses: {
            orderBy: { createdAt: "desc" },
            select: {
              overallRating: true,
              contentRating: true,
              teachingRating: true,
              workloadRating: true,
              comment: true,
            },
          },
        },
      },
    },
  });

  if (!offering) {
    throw new NotFoundError("Course offering not found.");
  }

  const enrolledCount = offering.sections.reduce(
    (sum, s) => sum + s._count.enrollments,
    0
  );

  const form = offering.feedbackForm;
  if (!form) {
    return {
      offeringId: offering.id,
      isArchived: offering.status === CourseOfferingStatus.ARCHIVED,
      formTitle: "End-of-Term Course Evaluation",
      formDescription: null,
      isOpen: false,
      minResponsesToShowComments: 3,
      enrolledCount,
      responseRate: 0,
      summary: aggregateFeedbackResponses([], 3),
    };
  }

  const summary = aggregateFeedbackResponses(
    form.responses,
    form.minResponsesToShowComments
  );
  const responseRate =
    enrolledCount === 0
      ? 0
      : Math.min(100, round1((summary.responseCount / enrolledCount) * 100));

  return {
    offeringId: offering.id,
    isArchived: offering.status === CourseOfferingStatus.ARCHIVED,
    formTitle: form.title,
    formDescription: form.description,
    isOpen: form.isOpen,
    minResponsesToShowComments: form.minResponsesToShowComments,
    enrolledCount,
    responseRate,
    summary,
  };
}
