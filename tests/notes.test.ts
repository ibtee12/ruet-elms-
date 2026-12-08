import { describe, it, expect, vi, beforeEach } from "vitest";
import { NoteVisibility, Role } from "@prisma/client";
import { ForbiddenError } from "@/lib/auth/errors";

const {
  mockRequireUser,
  mockAssertCanViewOffering,
  mockCanViewOffering,
  mockRevalidatePath,
  mockNoteFindMany,
  mockNoteFindUnique,
  mockNoteCreate,
  mockNoteUpdate,
  mockNoteDelete,
  mockEnrollmentFindMany,
  mockCourseOfferingFindUnique,
  mockMaterialFindMany,
  mockMaterialFindUnique,
} = vi.hoisted(() => ({
  mockRequireUser: vi.fn(),
  mockAssertCanViewOffering: vi.fn(),
  mockCanViewOffering: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockNoteFindMany: vi.fn(),
  mockNoteFindUnique: vi.fn(),
  mockNoteCreate: vi.fn(),
  mockNoteUpdate: vi.fn(),
  mockNoteDelete: vi.fn(),
  mockEnrollmentFindMany: vi.fn(),
  mockCourseOfferingFindUnique: vi.fn(),
  mockMaterialFindMany: vi.fn(),
  mockMaterialFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  requireUser: mockRequireUser,
}));

vi.mock("@/lib/auth/guards", () => ({
  assertCanViewOffering: mockAssertCanViewOffering,
  canViewOffering: mockCanViewOffering,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    lectureNote: {
      findMany: mockNoteFindMany,
      findUnique: mockNoteFindUnique,
      create: mockNoteCreate,
      update: mockNoteUpdate,
      delete: mockNoteDelete,
    },
    enrollment: {
      findMany: mockEnrollmentFindMany,
    },
    courseOffering: {
      findUnique: mockCourseOfferingFindUnique,
    },
    material: {
      findMany: mockMaterialFindMany,
      findUnique: mockMaterialFindUnique,
    },
  },
}));

import {
  createLectureNoteSchema,
  updateLectureNoteSchema,
} from "@/lib/validations/notes";
import { getPersonalNotes, getOfferingNotes } from "@/services/notes";
import {
  createLectureNoteAction,
  updateLectureNoteAction,
  deleteLectureNoteAction,
} from "@/actions/notes";

describe("T8: Lecture Notes & Personal Study Workspace (v1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Zod Validation", () => {
    it("requires offeringId for COURSE_SHARED notes and allows standalone PRIVATE notes", () => {
      expect(
        createLectureNoteSchema.safeParse({
          title: "Shared note",
          content: "Summary",
          visibility: "COURSE_SHARED",
          offeringId: null,
        }).success
      ).toBe(false);

      expect(
        updateLectureNoteSchema.safeParse({
          noteId: "n1",
          title: "Shared note",
          content: "Summary",
          visibility: "COURSE_SHARED",
          offeringId: "",
        }).success
      ).toBe(false);

      expect(
        createLectureNoteSchema.safeParse({
          title: "Personal thought",
          content: "Remember to review Chapter 4",
          visibility: "PRIVATE",
        }).success
      ).toBe(true);
    });
  });

  describe("Private Note Isolation & Scoping", () => {
    it("scopes getPersonalNotes strictly to caller authorId", async () => {
      mockNoteFindMany.mockResolvedValue([]);
      mockEnrollmentFindMany.mockResolvedValue([]);

      await getPersonalNotes("stu_1", "graph");

      expect(mockNoteFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            authorId: "stu_1",
          }),
        })
      );
    });

    it("enforces assertCanViewOffering and never queries other users' PRIVATE notes in getOfferingNotes", async () => {
      mockAssertCanViewOffering.mockResolvedValue(undefined);
      mockNoteFindMany.mockResolvedValue([]);
      mockCourseOfferingFindUnique.mockResolvedValue({
        id: "off_1",
        course: { code: "CSE 3205", title: "SE" },
      });
      mockMaterialFindMany.mockResolvedValue([]);

      await getOfferingNotes("off_1", { id: "teacher_1", role: Role.TEACHER });

      expect(mockAssertCanViewOffering).toHaveBeenCalledWith(
        { id: "teacher_1", role: Role.TEACHER },
        "off_1"
      );

      const whereArg = mockNoteFindMany.mock.calls[0][0].where;
      expect(whereArg.offeringId).toBe("off_1");
      expect(whereArg.AND).toEqual([
        {
          OR: [{ authorId: "teacher_1" }, { visibility: "COURSE_SHARED" }],
        },
      ]);
    });

    it("rejects edit and delete by non-authors (both another student and a teacher)", async () => {
      mockNoteFindUnique.mockResolvedValue({
        id: "note_1",
        authorId: "stu_owner",
        offeringId: "off_1",
      });

      // Another student cannot edit or delete
      mockRequireUser.mockResolvedValue({ id: "stu_other", role: Role.STUDENT });
      await expect(
        updateLectureNoteAction({
          noteId: "note_1",
          title: "Hacked",
          content: "Overwrite",
          visibility: NoteVisibility.PRIVATE,
        })
      ).rejects.toThrow(ForbiddenError);
      await expect(
        deleteLectureNoteAction({ noteId: "note_1" })
      ).rejects.toThrow(ForbiddenError);

      // Even a teacher cannot edit or delete a student's note
      mockRequireUser.mockResolvedValue({ id: "teacher_1", role: Role.TEACHER });
      await expect(
        updateLectureNoteAction({
          noteId: "note_1",
          title: "Teacher Edit",
          content: "Overwrite",
          visibility: NoteVisibility.PRIVATE,
        })
      ).rejects.toThrow(ForbiddenError);
      await expect(
        deleteLectureNoteAction({ noteId: "note_1" })
      ).rejects.toThrow(ForbiddenError);

      expect(mockNoteUpdate).not.toHaveBeenCalled();
      expect(mockNoteDelete).not.toHaveBeenCalled();
    });
  });

  describe("XSS Sanitization & Persistence", () => {
    it("sanitizes XSS payloads on createLectureNoteAction before storing", async () => {
      mockRequireUser.mockResolvedValue({ id: "stu_1", role: Role.STUDENT });
      mockCanViewOffering.mockResolvedValue(true);
      mockNoteCreate.mockResolvedValue({ id: "note_created" });

      const res = await createLectureNoteAction({
        title: "Lecture 2 Notes",
        content:
          '<script>alert(1)</script><img src=x onerror="alert(2)" /><b>Key Formula</b>',
        visibility: NoteVisibility.COURSE_SHARED,
        offeringId: "off_1",
      });

      expect(res).toEqual({ success: true, noteId: "note_created" });
      const createdData = mockNoteCreate.mock.calls[0][0].data;
      expect(createdData.content).not.toContain("<script>");
      expect(createdData.content).not.toContain("onerror");
      expect(createdData.content).toContain("<b>Key Formula</b>");
      expect(mockRevalidatePath).toHaveBeenCalledWith("/notes");
      expect(mockRevalidatePath).toHaveBeenCalledWith("/courses/off_1/notes");
    });
  });
});
