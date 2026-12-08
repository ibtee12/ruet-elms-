-- CreateTable
CREATE TABLE "CourseFeedbackForm" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'End-of-Term Course Evaluation',
    "description" TEXT,
    "isOpen" BOOLEAN NOT NULL DEFAULT false,
    "minResponsesToShowComments" INTEGER NOT NULL DEFAULT 3,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseFeedbackForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseFeedbackSubmission" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseFeedbackSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseFeedbackResponse" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "overallRating" INTEGER NOT NULL,
    "contentRating" INTEGER NOT NULL,
    "teachingRating" INTEGER NOT NULL,
    "workloadRating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseFeedbackResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CourseFeedbackForm_offeringId_key" ON "CourseFeedbackForm"("offeringId");

-- CreateIndex
CREATE INDEX "CourseFeedbackSubmission_formId_idx" ON "CourseFeedbackSubmission"("formId");

-- CreateIndex
CREATE INDEX "CourseFeedbackSubmission_studentId_idx" ON "CourseFeedbackSubmission"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseFeedbackSubmission_formId_studentId_key" ON "CourseFeedbackSubmission"("formId", "studentId");

-- CreateIndex
CREATE INDEX "CourseFeedbackResponse_formId_idx" ON "CourseFeedbackResponse"("formId");

-- AddForeignKey
ALTER TABLE "CourseFeedbackForm" ADD CONSTRAINT "CourseFeedbackForm_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "CourseOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseFeedbackSubmission" ADD CONSTRAINT "CourseFeedbackSubmission_formId_fkey" FOREIGN KEY ("formId") REFERENCES "CourseFeedbackForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseFeedbackSubmission" ADD CONSTRAINT "CourseFeedbackSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseFeedbackResponse" ADD CONSTRAINT "CourseFeedbackResponse_formId_fkey" FOREIGN KEY ("formId") REFERENCES "CourseFeedbackForm"("id") ON DELETE CASCADE ON UPDATE CASCADE;
