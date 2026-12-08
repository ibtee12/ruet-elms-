import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { Role } from "@prisma/client";

const {
  mockGetServerSession,
  mockOfferingsVisibleTo,
  mockStudentProfileFindUnique,
  mockTeacherProfileFindUnique,
  mockCourseOfferingFindMany,
  mockMaterialFindMany,
  mockAssignmentFindMany,
  mockAnnouncementFindMany,
  mockThreadFindMany,
} = vi.hoisted(() => ({
  mockGetServerSession: vi.fn(),
  mockOfferingsVisibleTo: vi.fn(),
  mockStudentProfileFindUnique: vi.fn(),
  mockTeacherProfileFindUnique: vi.fn(),
  mockCourseOfferingFindMany: vi.fn(),
  mockMaterialFindMany: vi.fn(),
  mockAssignmentFindMany: vi.fn(),
  mockAnnouncementFindMany: vi.fn(),
  mockThreadFindMany: vi.fn(),
}));

vi.mock("next-auth/next", () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock("@/lib/auth", () => ({
  authOptions: {},
}));

vi.mock("@/lib/auth/scopes", () => ({
  offeringsVisibleTo: mockOfferingsVisibleTo,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    studentProfile: { findUnique: mockStudentProfileFindUnique },
    teacherProfile: { findUnique: mockTeacherProfileFindUnique },
    courseOffering: { findMany: mockCourseOfferingFindMany },
    material: { findMany: mockMaterialFindMany },
    assignment: { findMany: mockAssignmentFindMany },
    announcement: { findMany: mockAnnouncementFindMany },
    thread: { findMany: mockThreadFindMany },
  },
}));

import { globalSearch } from "@/services/search";
import { GET } from "@/app/api/search/route";

describe("T3: RBAC-Scoped Global Search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStudentProfileFindUnique.mockResolvedValue({ departmentId: "dept_cse" });
    mockTeacherProfileFindUnique.mockResolvedValue({ departmentId: "dept_cse" });
    mockOfferingsVisibleTo.mockResolvedValue({ status: "PUBLISHED" });
  });

  it("returns empty results with zero DB queries when query is shorter than 2 chars", async () => {
    const res1 = await globalSearch(
      { id: "stu_1", role: Role.STUDENT },
      { query: " " }
    );
    const res2 = await globalSearch(
      { id: "stu_1", role: Role.STUDENT },
      { query: " a " }
    );

    expect(res1).toEqual({
      query: "",
      results: [],
      counts: {
        all: 0,
        courses: 0,
        materials: 0,
        assignments: 0,
        announcements: 0,
        discussions: 0,
      },
    });
    expect(res2.results).toEqual([]);
    expect(mockOfferingsVisibleTo).not.toHaveBeenCalled();
    expect(mockCourseOfferingFindMany).not.toHaveBeenCalled();
  });

  it("enforces student RBAC isolation (published materials/assignments, non-deleted threads, student URLs)", async () => {
    const now = new Date("2026-12-08T10:00:00.000Z");

    // 1st call resolves visible offering IDs; 2nd call searches offerings
    mockCourseOfferingFindMany
      .mockResolvedValueOnce([{ id: "off_enrolled" }])
      .mockResolvedValueOnce([
        {
          id: "off_enrolled",
          term: "Even",
          academicYear: "2026",
          status: "PUBLISHED",
          updatedAt: now,
          course: {
            code: "CSE 3205",
            title: "Software Engineering",
            description: "<p>Core <strong>SE</strong> course</p>",
          },
        },
      ]);

    mockMaterialFindMany.mockResolvedValue([
      {
        id: "mat_1",
        title: "Lecture 1 Slides",
        description: null,
        type: "FILE",
        updatedAt: now,
        module: {
          title: "Week 1",
          offeringId: "off_enrolled",
          offering: { course: { code: "CSE 3205" } },
        },
      },
    ]);

    mockAssignmentFindMany.mockResolvedValue([
      {
        id: "assign_1",
        offeringId: "off_enrolled",
        title: "UML Lab",
        description: "<p>Draw class diagrams</p>",
        updatedAt: now,
        offering: { course: { code: "CSE 3205" } },
      },
    ]);

    mockAnnouncementFindMany.mockResolvedValue([
      {
        id: "ann_1",
        offeringId: null,
        departmentId: "dept_cse",
        title: "CSE Seminar",
        body: "Starts at 10 AM",
        updatedAt: now,
        offering: null,
        department: { code: "CSE" },
      },
    ]);

    mockThreadFindMany.mockResolvedValue([
      {
        id: "thr_1",
        offeringId: "off_enrolled",
        title: "UML Question",
        content: "Should associations have multiplicity?",
        updatedAt: now,
        offering: { course: { code: "CSE 3205" } },
      },
    ]);

    const res = await globalSearch(
      { id: "stu_1", role: Role.STUDENT },
      { query: "SE" }
    );

    expect(mockOfferingsVisibleTo).toHaveBeenCalledWith({
      id: "stu_1",
      role: Role.STUDENT,
    });
    expect(mockMaterialFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          published: true,
          module: { offeringId: { in: ["off_enrolled"] } },
        }),
      })
    );
    expect(mockAssignmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          published: true,
          offeringId: { in: ["off_enrolled"] },
        }),
      })
    );
    expect(mockThreadFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          offeringId: { in: ["off_enrolled"] },
        }),
      })
    );

    expect(res.counts).toEqual({
      all: 5,
      courses: 1,
      materials: 1,
      assignments: 1,
      announcements: 1,
      discussions: 1,
    });

    const courseItem = res.results.find((r) => r.category === "courses");
    expect(courseItem?.href).toBe("/courses/off_enrolled");
    expect(courseItem?.snippet).toBe("Core SE course");

    const assignItem = res.results.find((r) => r.category === "assignments");
    expect(assignItem?.href).toBe("/courses/off_enrolled/assignments/assign_1");

    const threadItem = res.results.find((r) => r.category === "discussions");
    expect(threadItem?.href).toBe("/courses/off_enrolled/discussions/thr_1");
  });

  it("allows teachers to search unpublished items and returns /teach/... URLs", async () => {
    const now = new Date("2026-12-08T10:00:00.000Z");

    mockCourseOfferingFindMany
      .mockResolvedValueOnce([{ id: "off_teach" }])
      .mockResolvedValueOnce([]);
    mockMaterialFindMany.mockResolvedValue([]);
    mockAssignmentFindMany.mockResolvedValue([
      {
        id: "assign_draft",
        offeringId: "off_teach",
        title: "Draft Midterm Project",
        description: "Draft description",
        updatedAt: now,
        offering: { course: { code: "CSE 3205" } },
      },
    ]);
    mockAnnouncementFindMany.mockResolvedValue([]);
    mockThreadFindMany.mockResolvedValue([]);

    const res = await globalSearch(
      { id: "teacher_1", role: Role.TEACHER },
      { query: "Draft", category: "assignments" }
    );

    // Category filter skips other queries
    expect(mockMaterialFindMany).not.toHaveBeenCalled();
    expect(mockThreadFindMany).not.toHaveBeenCalled();

    const assignWhere = mockAssignmentFindMany.mock.calls[0][0].where;
    expect(assignWhere.published).toBeUndefined();

    expect(res.results).toHaveLength(1);
    expect(res.results[0].href).toBe("/teach/off_teach/assignments");
  });

  it("handles GET /api/search authentication, validation, and success response", async () => {
    mockGetServerSession.mockResolvedValueOnce(null);
    const unauthRes = await GET(
      new NextRequest("http://localhost:3000/api/search?q=cse")
    );
    expect(unauthRes.status).toBe(401);

    mockGetServerSession.mockResolvedValue({
      user: { id: "stu_1", role: Role.STUDENT },
    });
    const invalidCatRes = await GET(
      new NextRequest("http://localhost:3000/api/search?q=cse&category=invalid")
    );
    expect(invalidCatRes.status).toBe(400);

    mockCourseOfferingFindMany.mockResolvedValue([]);
    mockAnnouncementFindMany.mockResolvedValue([]);
    const okRes = await GET(
      new NextRequest(
        "http://localhost:3000/api/search?q=cse&category=all&limit=10"
      )
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toEqual({
      query: "cse",
      results: [],
      counts: {
        all: 0,
        courses: 0,
        materials: 0,
        assignments: 0,
        announcements: 0,
        discussions: 0,
      },
    });
  });
});
