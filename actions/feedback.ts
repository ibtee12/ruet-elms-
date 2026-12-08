"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import {
  assertAnalyticsAccess,
  assertOfferingTeacher,
  assertOfferingWritable,
} from "@/lib/auth/guards";
import { ValidationError } from "@/lib/auth/errors";
import { getClientIp } from "@/lib/utils/ip";
import {
  saveFeedbackFormSchema,
  toggleFeedbackFormSchema,
  submitCourseFeedbackSchema,
  SaveFeedbackFormInput,
  ToggleFeedbackFormInput,
  SubmitCourseFeedbackInput,
} from "@/lib/validations/feedback";
import { submitAnonymousFeedback } from "@/services/feedback";

async function getSafeClientIp(): Promise<string> {
  try {
    const headerList = await headers();
    return getClientIp(headerList);
  } catch {
    return "127.0.0.1";
  }
}

function revalidateFeedbackPaths(offeringId: string) {
  revalidatePath(`/teach/${offeringId}/feedback`);
  revalidatePath(`/courses/${offeringId}/feedback`);
}

async function assertCanManageFeedbackForm(
  caller: { id: string; role: Role },
  offeringId: string
) {
  if (caller.role === Role.TEACHER) {
    await assertOfferingTeacher(caller.id, offeringId, { allowTA: false });
  } else {
    await assertAnalyticsAccess(caller, offeringId);
  }
  await assertOfferingWritable(offeringId);
}

export async function saveFeedbackFormAction(input: SaveFeedbackFormInput) {
  const caller = await requireRole(
    Role.TEACHER,
    Role.DEPT_ADMIN,
    Role.SUPER_ADMIN
  );
  const parsed = saveFeedbackFormSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid feedback form configuration."
    );
  }

  const { offeringId, title, description, minResponsesToShowComments } =
    parsed.data;

  await assertCanManageFeedbackForm(caller, offeringId);
  const ip = await getSafeClientIp();

  const saved = await prisma.$transaction(async (tx) => {
    const form = await tx.courseFeedbackForm.upsert({
      where: { offeringId },
      update: {
        title,
        description: description || null,
        minResponsesToShowComments,
      },
      create: {
        offeringId,
        title,
        description: description || null,
        minResponsesToShowComments,
        isOpen: false,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "FEEDBACK_FORM_UPDATED",
        objectType: "CourseFeedbackForm",
        objectId: form.id,
        description: `Updated feedback form settings for offering ${offeringId}.`,
        ip,
      },
    });

    return form;
  });

  revalidateFeedbackPaths(offeringId);

  return { success: true, formId: saved.id };
}

export async function toggleFeedbackFormOpenAction(
  input: ToggleFeedbackFormInput
) {
  const caller = await requireRole(
    Role.TEACHER,
    Role.DEPT_ADMIN,
    Role.SUPER_ADMIN
  );
  const parsed = toggleFeedbackFormSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid feedback toggle payload."
    );
  }

  const { offeringId, isOpen } = parsed.data;
  await assertCanManageFeedbackForm(caller, offeringId);
  const ip = await getSafeClientIp();

  const saved = await prisma.$transaction(async (tx) => {
    const form = await tx.courseFeedbackForm.upsert({
      where: { offeringId },
      update: { isOpen },
      create: {
        offeringId,
        isOpen,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: caller.id,
        action: "FEEDBACK_FORM_TOGGLED",
        objectType: "CourseFeedbackForm",
        objectId: form.id,
        description: `${isOpen ? "Opened" : "Closed"} anonymous course feedback for offering ${offeringId}.`,
        ip,
      },
    });

    return form;
  });

  revalidateFeedbackPaths(offeringId);

  return { success: true, isOpen: saved.isOpen };
}

export async function submitCourseFeedbackAction(
  input: SubmitCourseFeedbackInput
) {
  const caller = await requireRole(Role.STUDENT, Role.SUPER_ADMIN);
  const parsed = submitCourseFeedbackSchema.safeParse(input);

  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message || "Invalid feedback submission."
    );
  }

  const {
    offeringId,
    overallRating,
    contentRating,
    teachingRating,
    workloadRating,
    comment,
  } = parsed.data;

  await submitAnonymousFeedback(offeringId, caller.id, {
    overallRating,
    contentRating,
    teachingRating,
    workloadRating,
    comment,
  });

  revalidateFeedbackPaths(offeringId);

  return { success: true };
}
