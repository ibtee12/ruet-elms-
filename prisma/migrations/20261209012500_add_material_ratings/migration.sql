-- CreateTable
CREATE TABLE "MaterialRating" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "isHelpful" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MaterialRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MaterialRating_materialId_idx" ON "MaterialRating"("materialId");

-- CreateIndex
CREATE INDEX "MaterialRating_studentId_idx" ON "MaterialRating"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialRating_materialId_studentId_key" ON "MaterialRating"("materialId", "studentId");

-- AddForeignKey
ALTER TABLE "MaterialRating" ADD CONSTRAINT "MaterialRating_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialRating" ADD CONSTRAINT "MaterialRating_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
