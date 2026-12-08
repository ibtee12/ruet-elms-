-- CreateEnum
CREATE TYPE "NoteVisibility" AS ENUM ('PRIVATE', 'COURSE_SHARED');

-- CreateTable
CREATE TABLE "LectureNote" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "offeringId" TEXT,
    "materialId" TEXT,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "visibility" "NoteVisibility" NOT NULL DEFAULT 'PRIVATE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LectureNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LectureNote_authorId_updatedAt_idx" ON "LectureNote"("authorId", "updatedAt");

-- CreateIndex
CREATE INDEX "LectureNote_offeringId_visibility_idx" ON "LectureNote"("offeringId", "visibility");

-- AddForeignKey
ALTER TABLE "LectureNote" ADD CONSTRAINT "LectureNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LectureNote" ADD CONSTRAINT "LectureNote_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "CourseOffering"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LectureNote" ADD CONSTRAINT "LectureNote_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE SET NULL ON UPDATE CASCADE;
