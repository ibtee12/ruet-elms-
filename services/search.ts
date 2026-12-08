import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { offeringsVisibleTo } from "@/lib/auth/scopes";

export const SEARCH_CATEGORIES = [
  "all",
  "courses",
  "materials",
  "assignments",
  "announcements",
  "discussions",
] as const;

export type SearchCategory = (typeof SEARCH_CATEGORIES)[number];
export type SearchResultCategory = Exclude<SearchCategory, "all">;

export const searchQuerySchema = z.object({
  q: z.string().trim().default(""),
  category: z.enum(SEARCH_CATEGORIES).default("all"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export interface SearchResultItem {
  id: string;
  category: SearchResultCategory;
  title: string;
  snippet: string;
  courseCode?: string;
  offeringId?: string;
  href: string;
  updatedAt: string;
}

export interface SearchCounts {
  all: number;
  courses: number;
  materials: number;
  assignments: number;
  announcements: number;
  discussions: number;
}

export interface GlobalSearchResponse {
  query: string;
  results: SearchResultItem[];
  counts: SearchCounts;
}

function toPlainSnippet(text: string | null | undefined, maxLen = 140): string {
  if (!text) return "";
  const stripped = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (stripped.length <= maxLen) return stripped;
  return `${stripped.slice(0, maxLen - 1).trimEnd()}…`;
}

function emptyCounts(): SearchCounts {
  return {
    all: 0,
    courses: 0,
    materials: 0,
    assignments: 0,
    announcements: 0,
    discussions: 0,
  };
}

function buildCoursePortalLink(
  role: Role,
  offeringId: string,
  subpath: string
): string {
  if (role === Role.STUDENT) {
    return `/courses/${offeringId}${subpath}`;
  }
  if (role === Role.DEPT_ADMIN) {
    if (subpath === "") return `/dept/offerings/${offeringId}`;
    return `/dept/offerings/${offeringId}`;
  }
  return `/teach/${offeringId}${subpath}`;
}

async function resolveUserDepartmentId(user: {
  id: string;
  role: Role;
}): Promise<string | null> {
  if (user.role === Role.SUPER_ADMIN) {
    return null;
  }

  if (user.role === Role.STUDENT) {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: user.id },
      select: { departmentId: true },
    });
    return profile?.departmentId ?? null;
  }

  const profile = await prisma.teacherProfile.findUnique({
    where: { userId: user.id },
    select: { departmentId: true },
  });
  return profile?.departmentId ?? null;
}

/**
 * Executes a unified, RBAC-scoped search across courses, materials,
 * assignments, announcements, and discussion threads.
 */
export async function globalSearch(
  user: { id: string; role: Role },
  params: { query: string; category?: SearchCategory; limit?: number }
): Promise<GlobalSearchResponse> {
  const query = params.query.trim();
  const category = params.category ?? "all";
  const limit = Math.min(50, Math.max(1, Math.trunc(params.limit ?? 20)));

  if (query.length < 2) {
    return {
      query,
      results: [],
      counts: emptyCounts(),
    };
  }

  const [offeringWhere, departmentId] = await Promise.all([
    offeringsVisibleTo(user),
    resolveUserDepartmentId(user),
  ]);

  const visibleOfferings = await prisma.courseOffering.findMany({
    where: offeringWhere,
    select: { id: true },
  });
  const visibleOfferingIds = visibleOfferings.map((o) => o.id);

  const shouldSearch = (target: SearchResultCategory) =>
    category === "all" || category === target;

  const perCategoryTake = category === "all" ? Math.min(limit, 15) : limit;
  const isStudent = user.role === Role.STUDENT;

  const [
    offeringsRaw,
    materialsRaw,
    assignmentsRaw,
    announcementsRaw,
    threadsRaw,
  ] = await Promise.all([
    shouldSearch("courses") && visibleOfferingIds.length > 0
      ? prisma.courseOffering.findMany({
          where: {
            id: { in: visibleOfferingIds },
            OR: [
              { course: { code: { contains: query, mode: "insensitive" } } },
              { course: { title: { contains: query, mode: "insensitive" } } },
              { term: { contains: query, mode: "insensitive" } },
            ],
          },
          take: perCategoryTake,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            term: true,
            academicYear: true,
            status: true,
            updatedAt: true,
            course: {
              select: {
                code: true,
                title: true,
                description: true,
              },
            },
          },
        })
      : Promise.resolve([]),

    shouldSearch("materials") && visibleOfferingIds.length > 0
      ? prisma.material.findMany({
          where: {
            module: {
              offeringId: { in: visibleOfferingIds },
            },
            ...(isStudent ? { published: true } : {}),
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { description: { contains: query, mode: "insensitive" } },
            ],
          },
          take: perCategoryTake,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            title: true,
            description: true,
            type: true,
            updatedAt: true,
            module: {
              select: {
                title: true,
                offeringId: true,
                offering: {
                  select: {
                    course: { select: { code: true } },
                  },
                },
              },
            },
          },
        })
      : Promise.resolve([]),

    shouldSearch("assignments") && visibleOfferingIds.length > 0
      ? prisma.assignment.findMany({
          where: {
            offeringId: { in: visibleOfferingIds },
            ...(isStudent ? { published: true } : {}),
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { description: { contains: query, mode: "insensitive" } },
            ],
          },
          take: perCategoryTake,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            offeringId: true,
            title: true,
            description: true,
            updatedAt: true,
            offering: {
              select: {
                course: { select: { code: true } },
              },
            },
          },
        })
      : Promise.resolve([]),

    shouldSearch("announcements") &&
    (visibleOfferingIds.length > 0 ||
      departmentId !== null ||
      user.role === Role.SUPER_ADMIN)
      ? prisma.announcement.findMany({
          where: {
            AND: [
              {
                OR: [
                  ...(visibleOfferingIds.length > 0
                    ? [{ offeringId: { in: visibleOfferingIds } }]
                    : []),
                  ...(user.role === Role.SUPER_ADMIN
                    ? [{ departmentId: { not: null } }]
                    : departmentId
                      ? [{ departmentId }]
                      : []),
                ],
              },
              {
                OR: [
                  { title: { contains: query, mode: "insensitive" } },
                  { body: { contains: query, mode: "insensitive" } },
                ],
              },
            ],
          },
          take: perCategoryTake,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            offeringId: true,
            departmentId: true,
            title: true,
            body: true,
            updatedAt: true,
            offering: {
              select: {
                course: { select: { code: true } },
              },
            },
            department: {
              select: { code: true },
            },
          },
        })
      : Promise.resolve([]),

    shouldSearch("discussions") && visibleOfferingIds.length > 0
      ? prisma.thread.findMany({
          where: {
            offeringId: { in: visibleOfferingIds },
            deletedAt: null,
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { content: { contains: query, mode: "insensitive" } },
            ],
          },
          take: perCategoryTake,
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            offeringId: true,
            title: true,
            content: true,
            updatedAt: true,
            offering: {
              select: {
                course: { select: { code: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const courseResults: SearchResultItem[] = offeringsRaw.map((o) => ({
    id: o.id,
    category: "courses",
    title: `${o.course.code}: ${o.course.title}`,
    snippet:
      toPlainSnippet(o.course.description) ||
      `${o.term} ${o.academicYear} • ${o.status}`,
    courseCode: o.course.code,
    offeringId: o.id,
    href: buildCoursePortalLink(user.role, o.id, ""),
    updatedAt: o.updatedAt.toISOString(),
  }));

  const materialResults: SearchResultItem[] = materialsRaw.map((m) => ({
    id: m.id,
    category: "materials",
    title: m.title,
    snippet:
      toPlainSnippet(m.description) ||
      `${m.type} in ${m.module.title}`,
    courseCode: m.module.offering.course.code,
    offeringId: m.module.offeringId,
    href: buildCoursePortalLink(user.role, m.module.offeringId, "/materials"),
    updatedAt: m.updatedAt.toISOString(),
  }));

  const assignmentResults: SearchResultItem[] = assignmentsRaw.map((a) => ({
    id: a.id,
    category: "assignments",
    title: a.title,
    snippet: toPlainSnippet(a.description) || "Course assignment",
    courseCode: a.offering.course.code,
    offeringId: a.offeringId,
    href:
      user.role === Role.STUDENT
        ? `/courses/${a.offeringId}/assignments/${a.id}`
        : buildCoursePortalLink(user.role, a.offeringId, "/assignments"),
    updatedAt: a.updatedAt.toISOString(),
  }));

  const announcementResults: SearchResultItem[] = announcementsRaw.map((an) => {
    let href = "/notifications";
    if (an.offeringId) {
      href =
        user.role === Role.STUDENT
          ? `/courses/${an.offeringId}`
          : user.role === Role.DEPT_ADMIN
            ? `/dept/offerings/${an.offeringId}`
            : `/teach/${an.offeringId}/announcements`;
    } else if (an.departmentId) {
      href =
        user.role === Role.DEPT_ADMIN || user.role === Role.SUPER_ADMIN
          ? "/dept/announcements"
          : "/dashboard";
    }

    return {
      id: an.id,
      category: "announcements",
      title: an.title,
      snippet: toPlainSnippet(an.body),
      courseCode:
        an.offering?.course.code ??
        (an.department?.code ? `${an.department.code} Dept` : undefined),
      offeringId: an.offeringId ?? undefined,
      href,
      updatedAt: an.updatedAt.toISOString(),
    };
  });

  const discussionResults: SearchResultItem[] = threadsRaw.map((t) => ({
    id: t.id,
    category: "discussions",
    title: t.title,
    snippet: toPlainSnippet(t.content),
    courseCode: t.offering.course.code,
    offeringId: t.offeringId,
    href:
      user.role === Role.DEPT_ADMIN
        ? `/dept/offerings/${t.offeringId}`
        : buildCoursePortalLink(user.role, t.offeringId, `/discussions/${t.id}`),
    updatedAt: t.updatedAt.toISOString(),
  }));

  const counts: SearchCounts = {
    all:
      courseResults.length +
      materialResults.length +
      assignmentResults.length +
      announcementResults.length +
      discussionResults.length,
    courses: courseResults.length,
    materials: materialResults.length,
    assignments: assignmentResults.length,
    announcements: announcementResults.length,
    discussions: discussionResults.length,
  };

  const results = [
    ...courseResults,
    ...materialResults,
    ...assignmentResults,
    ...announcementResults,
    ...discussionResults,
  ]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit);

  return {
    query,
    results,
    counts,
  };
}
