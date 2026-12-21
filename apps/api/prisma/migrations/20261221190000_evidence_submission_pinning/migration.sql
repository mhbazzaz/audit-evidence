-- CreateEnum
CREATE TYPE "SubmissionIntegrity" AS ENUM ('PINNED', 'UNVERIFIED');

-- AlterTable
ALTER TABLE "Evidence" ADD COLUMN "currentSubmissionId" UUID;

-- CreateTable
CREATE TABLE "EvidenceSubmission" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "submittedById" UUID NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "integrity" "SubmissionIntegrity" NOT NULL DEFAULT 'PINNED',
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" UUID,
    "reviewDecision" "EvidenceStatus",
    "reviewComment" TEXT,
    "reconciledAt" TIMESTAMP(3),
    "reconciledById" UUID,
    "reconciliationNote" TEXT,

    CONSTRAINT "EvidenceSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceSubmissionDocument" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "documentVersionId" UUID NOT NULL,
    "documentTitle" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,

    CONSTRAINT "EvidenceSubmissionDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EvidenceSubmissionControl" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "controlId" UUID NOT NULL,
    "controlCode" TEXT NOT NULL,
    "controlTitle" TEXT NOT NULL,
    "standardId" UUID NOT NULL,
    "standardCode" TEXT NOT NULL,
    "standardVersion" TEXT NOT NULL,

    CONSTRAINT "EvidenceSubmissionControl_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceSubmission_evidenceId_revision_key" ON "EvidenceSubmission"("evidenceId", "revision");

-- CreateIndex
CREATE INDEX "EvidenceSubmission_organizationId_evidenceId_submittedAt_idx" ON "EvidenceSubmission"("organizationId", "evidenceId", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceSubmissionDocument_submissionId_documentId_key" ON "EvidenceSubmissionDocument"("submissionId", "documentId");

-- CreateIndex
CREATE INDEX "EvidenceSubmissionDocument_documentVersionId_idx" ON "EvidenceSubmissionDocument"("documentVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "EvidenceSubmissionControl_submissionId_controlId_key" ON "EvidenceSubmissionControl"("submissionId", "controlId");

-- CreateIndex
CREATE INDEX "Evidence_currentSubmissionId_idx" ON "Evidence"("currentSubmissionId");

-- AddForeignKey
ALTER TABLE "EvidenceSubmission" ADD CONSTRAINT "EvidenceSubmission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmission" ADD CONSTRAINT "EvidenceSubmission_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmission" ADD CONSTRAINT "EvidenceSubmission_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmission" ADD CONSTRAINT "EvidenceSubmission_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmissionDocument" ADD CONSTRAINT "EvidenceSubmissionDocument_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "EvidenceSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmissionDocument" ADD CONSTRAINT "EvidenceSubmissionDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmissionDocument" ADD CONSTRAINT "EvidenceSubmissionDocument_documentVersionId_fkey" FOREIGN KEY ("documentVersionId") REFERENCES "DocumentVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmissionControl" ADD CONSTRAINT "EvidenceSubmissionControl_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "EvidenceSubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EvidenceSubmissionControl" ADD CONSTRAINT "EvidenceSubmissionControl_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_currentSubmissionId_fkey" FOREIGN KEY ("currentSubmissionId") REFERENCES "EvidenceSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill legacy non-draft evidence as unverified snapshots of the versions present at migration time.
-- These rows preserve the original decision. They do not claim that today's latest file was the reviewed file.
INSERT INTO "EvidenceSubmission" (
    "id",
    "organizationId",
    "evidenceId",
    "revision",
    "submittedById",
    "submittedAt",
    "integrity",
    "reviewedAt",
    "reviewedById",
    "reviewDecision",
    "reviewComment"
)
SELECT
    gen_random_uuid(),
    e."organizationId",
    e."id",
    1,
    e."ownerId",
    COALESCE(e."submittedAt", e."updatedAt"),
    'UNVERIFIED',
    e."reviewedAt",
    e."reviewedById",
    CASE WHEN e."status" IN ('APPROVED', 'REJECTED', 'EXPIRED', 'ARCHIVED') THEN e."status" ELSE NULL END,
    e."reviewComment"
FROM "Evidence" e
WHERE e."deletedAt" IS NULL
  AND e."status" <> 'DRAFT'
  AND NOT EXISTS (
      SELECT 1 FROM "EvidenceSubmission" s WHERE s."evidenceId" = e."id"
  );

INSERT INTO "EvidenceSubmissionDocument" (
    "id",
    "submissionId",
    "documentId",
    "documentVersionId",
    "documentTitle",
    "version",
    "fileName",
    "mimeType",
    "sizeBytes",
    "storageKey",
    "checksum"
)
SELECT
    gen_random_uuid(),
    s."id",
    d."id",
    v."id",
    d."title",
    v."version",
    v."fileName",
    v."mimeType",
    v."sizeBytes",
    v."storageKey",
    v."checksum"
FROM "EvidenceSubmission" s
JOIN "EvidenceDocument" ed ON ed."evidenceId" = s."evidenceId"
JOIN "Document" d ON d."id" = ed."documentId"
JOIN "DocumentVersion" v ON v."documentId" = d."id" AND v."version" = d."currentVersion"
WHERE s."integrity" = 'UNVERIFIED'
  AND s."revision" = 1
  AND NOT EXISTS (
      SELECT 1 FROM "EvidenceSubmissionDocument" sd WHERE sd."submissionId" = s."id" AND sd."documentId" = d."id"
  );

INSERT INTO "EvidenceSubmissionControl" (
    "id",
    "submissionId",
    "controlId",
    "controlCode",
    "controlTitle",
    "standardId",
    "standardCode",
    "standardVersion"
)
SELECT
    gen_random_uuid(),
    s."id",
    c."id",
    c."code",
    c."title",
    st."id",
    st."code",
    st."version"
FROM "EvidenceSubmission" s
JOIN "EvidenceControl" ec ON ec."evidenceId" = s."evidenceId"
JOIN "Control" c ON c."id" = ec."controlId"
JOIN "Standard" st ON st."id" = c."standardId"
WHERE s."integrity" = 'UNVERIFIED'
  AND s."revision" = 1
  AND NOT EXISTS (
      SELECT 1 FROM "EvidenceSubmissionControl" sc WHERE sc."submissionId" = s."id" AND sc."controlId" = c."id"
  );

UPDATE "Evidence" e
SET "currentSubmissionId" = s."id"
FROM "EvidenceSubmission" s
WHERE s."evidenceId" = e."id"
  AND s."revision" = 1
  AND e."currentSubmissionId" IS NULL
  AND e."status" <> 'DRAFT';
