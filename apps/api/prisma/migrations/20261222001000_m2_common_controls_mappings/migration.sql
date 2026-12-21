CREATE TYPE "MappingStrength" AS ENUM ('FULL', 'PARTIAL', 'RELATED');
CREATE TYPE "MappingLifecycle" AS ENUM ('DRAFT', 'APPROVED', 'RETIRED');
CREATE TYPE "ApplicabilityDecision" AS ENUM ('APPLICABLE', 'NOT_APPLICABLE', 'PARTIAL');
CREATE TYPE "FrameworkImportStatus" AS ENUM ('PREVIEW', 'VALIDATED', 'APPROVED', 'ACTIVE', 'RETIRED');

CREATE TABLE "CommonControl" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "ControlStatus" NOT NULL DEFAULT 'ACTIVE',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CommonControl_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommonControlEvidence" (
    "commonControlId" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,
    CONSTRAINT "CommonControlEvidence_pkey" PRIMARY KEY ("commonControlId","evidenceId")
);

CREATE TABLE "FrameworkMapping" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "commonControlId" UUID NOT NULL,
    "targetStandardId" UUID NOT NULL,
    "targetControlId" UUID NOT NULL,
    "strength" "MappingStrength" NOT NULL,
    "status" "MappingLifecycle" NOT NULL DEFAULT 'DRAFT',
    "applicability" "ApplicabilityDecision" NOT NULL DEFAULT 'APPLICABLE',
    "rationale" TEXT NOT NULL,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "origin" TEXT NOT NULL DEFAULT 'MANUAL',
    "reviewerId" UUID,
    "reviewedAt" TIMESTAMP(3),
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "inferredFromMappingId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FrameworkMapping_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApplicabilityRecord" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "standardId" UUID NOT NULL,
    "controlId" UUID,
    "requirementId" UUID,
    "decision" "ApplicabilityDecision" NOT NULL,
    "rationale" TEXT NOT NULL,
    "validFrom" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "actorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApplicabilityRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FrameworkImport" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provenance" TEXT NOT NULL,
    "edition" TEXT NOT NULL,
    "effectiveDate" TIMESTAMP(3),
    "status" "FrameworkImportStatus" NOT NULL DEFAULT 'PREVIEW',
    "payload" JSONB NOT NULL,
    "digest" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "standardId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FrameworkImport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CommonControl_organizationId_code_key" ON "CommonControl"("organizationId", "code");
CREATE INDEX "CommonControl_organizationId_status_idx" ON "CommonControl"("organizationId", "status");
CREATE UNIQUE INDEX "FrameworkMapping_organizationId_commonControlId_targetControlId_revision_key" ON "FrameworkMapping"("organizationId", "commonControlId", "targetControlId", "revision");
CREATE INDEX "FrameworkMapping_organizationId_status_targetStandardId_idx" ON "FrameworkMapping"("organizationId", "status", "targetStandardId");
CREATE INDEX "ApplicabilityRecord_organizationId_standardId_controlId_idx" ON "ApplicabilityRecord"("organizationId", "standardId", "controlId");
CREATE UNIQUE INDEX "FrameworkImport_organizationId_code_version_digest_key" ON "FrameworkImport"("organizationId", "code", "version", "digest");
CREATE INDEX "FrameworkImport_organizationId_status_idx" ON "FrameworkImport"("organizationId", "status");

ALTER TABLE "CommonControl" ADD CONSTRAINT "CommonControl_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommonControlEvidence" ADD CONSTRAINT "CommonControlEvidence_commonControlId_fkey" FOREIGN KEY ("commonControlId") REFERENCES "CommonControl"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CommonControlEvidence" ADD CONSTRAINT "CommonControlEvidence_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FrameworkMapping" ADD CONSTRAINT "FrameworkMapping_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FrameworkMapping" ADD CONSTRAINT "FrameworkMapping_commonControlId_fkey" FOREIGN KEY ("commonControlId") REFERENCES "CommonControl"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FrameworkMapping" ADD CONSTRAINT "FrameworkMapping_targetStandardId_fkey" FOREIGN KEY ("targetStandardId") REFERENCES "Standard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FrameworkMapping" ADD CONSTRAINT "FrameworkMapping_targetControlId_fkey" FOREIGN KEY ("targetControlId") REFERENCES "Control"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApplicabilityRecord" ADD CONSTRAINT "ApplicabilityRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApplicabilityRecord" ADD CONSTRAINT "ApplicabilityRecord_standardId_fkey" FOREIGN KEY ("standardId") REFERENCES "Standard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApplicabilityRecord" ADD CONSTRAINT "ApplicabilityRecord_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "Control"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FrameworkImport" ADD CONSTRAINT "FrameworkImport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "FrameworkImport" ADD CONSTRAINT "FrameworkImport_standardId_fkey" FOREIGN KEY ("standardId") REFERENCES "Standard"("id") ON DELETE SET NULL ON UPDATE CASCADE;
