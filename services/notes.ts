import { CourseOfferingStatus, NoteVisibility, Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertCanViewOffering } from "@/lib/auth/guards";

export interface LectureNoteItem {
  id: string;
  title: string;
  content: string;
  visibility: NoteVisibility;
  authorId: string;
  authorName: string;
  isMine: boolean;
  offeringId: string | null;
  courseCode: string | null;
  materialId: string | null;
  materialTitle: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteMaterialOption {
  id: string;
  title: string;
  offeringId: string;
}

export interface NoteCourseOption {
  offeringId: string;
  courseCode: string;
  courseTitle: string;
}

export interface NotesWorkspaceData {
  notes: LectureNoteItem[];
  courses: NoteCourseOption[];
  materials: NoteMaterialOption[];
  scopedOfferingId?: string;
}

function mapNoteItem(
  n: {
    id: string;
    title: string;
    content: string;
    visibility: NoteVisibility;
    authorId: string;
    author: { name: string };
    offeringId: string | null;
    offering: { course: { code: string } } | null;
    materialId: string | null;
    material: { title: string } | null;
    createdAt: Date;
    updatedAt: Date;
  },
  viewerId: string
): LectureNoteItem {
  return {
    id: n.id,
    title: n.title,
    content: n.content,
    visibility: n.visibility,
    authorId: n.authorId,
    authorName: n.author.name,
    isMine: n.authorId === viewerId,
    offeringId: n.offeringId,
    courseCode: n.offering?.course.code ?? null,
    materialId: n.materialId,
    materialTitle: n.material?.title ?? null,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

/**
 * Loads all personal notes authored by `userId` plus enrolled courses & published materials.
 */
export async function getPersonalNotes(
  userId: string,
  search?: string
): Promise<NotesWorkspaceData> {
  const trimmedSearch = search?.trim();
  const where: Prisma.LectureNoteWhereInput = {
    authorId: userId,
    ...(trimmedSearch
      ? {
          OR: [
            { title: { contains: trimmedSearch, mode: "insensitive" } },
            { content: { contains: trimmedSearch, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rawNotes, enrollments] = await Promise.all([
    prisma.lectureNote.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        author: { select: { name: true } },
        offering: { select: { course: { select: { code: true } } } },
        material: { select: { title: true } },
      },
    }),
    prisma.enrollment.findMany({
      where: {
        studentId: userId,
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
                course: { select: { code: true, title: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const courseMap = new Map<string, NoteCourseOption>();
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
  const rawMaterials =
    offeringIds.length > 0
      ? await prisma.material.findMany({
          where: {
            published: true,
            module: { offeringId: { in: offeringIds } },
          },
          orderBy: [{ module: { order: "asc" } }, { order: "asc" }],
          select: {
            id: true,
            title: true,
            module: { select: { offeringId: true } },
          },
        })
      : [];

  return {
    notes: rawNotes.map((n) => mapNoteItem(n, userId)),
    courses: Array.from(courseMap.values()).sort((a, b) =>
      a.courseCode.localeCompare(b.courseCode)
    ),
    materials: rawMaterials.map((m) => ({
      id: m.id,
      title: m.title,
      offeringId: m.module.offeringId,
    })),
  };
}

/**
 * Loads notes inside a course offering for an authorized viewer:
 * - Returns caller's own notes (PRIVATE or COURSE_SHARED) for this offering
 * - Plus COURSE_SHARED notes authored by other members of this offering
 * - NEVER returns another user's PRIVATE note
 */
export async function getOfferingNotes(
  offeringId: string,
  caller: { id: string; role: Role },
  search?: string
): Promise<NotesWorkspaceData> {
  await assertCanViewOffering(caller, offeringId);

  const trimmedSearch = search?.trim();
  const where: Prisma.LectureNoteWhereInput = {
    offeringId,
    AND: [
      {
        OR: [{ authorId: caller.id }, { visibility: "COURSE_SHARED" }],
      },
      ...(trimmedSearch
        ? [
            {
              OR: [
                { title: { contains: trimmedSearch, mode: "insensitive" as const } },
                { content: { contains: trimmedSearch, mode: "insensitive" as const } },
              ],
            },
          ]
        : []),
    ],
  };

  const [rawNotes, offering, rawMaterials] = await Promise.all([
    prisma.lectureNote.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        author: { select: { name: true } },
        offering: { select: { course: { select: { code: true } } } },
        material: { select: { title: true } },
      },
    }),
    prisma.courseOffering.findUnique({
      where: { id: offeringId },
      select: {
        id: true,
        course: { select: { code: true, title: true } },
      },
    }),
    prisma.material.findMany({
      where: {
        module: { offeringId },
        ...(caller.role === Role.STUDENT ? { published: true } : {}),
      },
      orderBy: [{ module: { order: "asc" } }, { order: "asc" }],
      select: {
        id: true,
        title: true,
        module: { select: { offeringId: true } },
      },
    }),
  ]);

  return {
    scopedOfferingId: offeringId,
    notes: rawNotes.map((n) => mapNoteItem(n, caller.id)),
    courses: offering
      ? [
          {
            offeringId: offering.id,
            courseCode: offering.course.code,
            courseTitle: offering.course.title,
          },
        ]
      : [],
    materials: rawMaterials.map((m) => ({
      id: m.id,
      title: m.title,
      offeringId: m.module.offeringId,
    })),
  };
}
