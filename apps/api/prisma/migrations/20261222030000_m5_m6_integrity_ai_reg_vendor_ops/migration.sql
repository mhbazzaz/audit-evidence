CREATE TABLE "CustodyEvent" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" UUID,
    "digest" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CustodyEvent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LegalHold" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "placedById" UUID NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "releaseReason" TEXT,
    "releasedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LegalHold_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "IntegrityExport" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,
    "submissionId" UUID,
    "manifest" JSONB NOT NULL,
    "digest" TEXT NOT NULL,
    "signature" TEXT,
    "status" TEXT NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IntegrityExport_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AiSuggestion" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "targetId" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "model" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedById" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiSuggestion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "GapAnalysis" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "locale" TEXT NOT NULL,
    "findings" JSONB NOT NULL,
    "citations" JSONB NOT NULL,
    "modelAvailable" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GapAnalysis_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RegulatorySource" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegulatorySource_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RegulatoryRevision" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'IMPORTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegulatoryRevision_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Obligation" (
    "id" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "ownerId" UUID,
    "superseded" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Obligation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RegulatoryTask" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "obligationId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RegulatoryTask_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Vendor" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "criticality" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ONBOARDING',
    "certificateExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "VendorInvitation" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VendorInvitation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "VendorRecord" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "vendorId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "internalOnly" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VendorRecord_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "BenchmarkRun" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "formulaVersion" TEXT NOT NULL,
    "cohort" TEXT NOT NULL,
    "sampleSize" INTEGER NOT NULL,
    "currentValue" DOUBLE PRECISION,
    "priorValue" DOUBLE PRECISION,
    "deltaPoints" DOUBLE PRECISION,
    "suppressed" BOOLEAN NOT NULL,
    "comparable" BOOLEAN NOT NULL,
    "notes" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BenchmarkRun_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LicenseEntitlement" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "installationId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "signature" TEXT NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LicenseEntitlement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CustodyEvent_organizationId_resourceType_resourceId_createdAt_idx" ON "CustodyEvent"("organizationId", "resourceType", "resourceId", "createdAt");
CREATE INDEX "LegalHold_organizationId_resourceType_resourceId_idx" ON "LegalHold"("organizationId", "resourceType", "resourceId");
CREATE UNIQUE INDEX "RegulatorySource_organizationId_code_key" ON "RegulatorySource"("organizationId", "code");
CREATE UNIQUE INDEX "RegulatoryRevision_organizationId_sourceId_digest_key" ON "RegulatoryRevision"("organizationId", "sourceId", "digest");
CREATE UNIQUE INDEX "Obligation_revisionId_code_key" ON "Obligation"("revisionId", "code");
CREATE UNIQUE INDEX "RegulatoryTask_obligationId_ownerId_key" ON "RegulatoryTask"("obligationId", "ownerId");
CREATE UNIQUE INDEX "Vendor_organizationId_code_key" ON "Vendor"("organizationId", "code");
CREATE UNIQUE INDEX "VendorInvitation_tokenHash_key" ON "VendorInvitation"("tokenHash");

ALTER TABLE "CustodyEvent" ADD CONSTRAINT "CustodyEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LegalHold" ADD CONSTRAINT "LegalHold_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IntegrityExport" ADD CONSTRAINT "IntegrityExport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AiSuggestion" ADD CONSTRAINT "AiSuggestion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GapAnalysis" ADD CONSTRAINT "GapAnalysis_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RegulatorySource" ADD CONSTRAINT "RegulatorySource_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RegulatoryRevision" ADD CONSTRAINT "RegulatoryRevision_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RegulatoryRevision" ADD CONSTRAINT "RegulatoryRevision_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "RegulatorySource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Obligation" ADD CONSTRAINT "Obligation_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "RegulatoryRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegulatoryTask" ADD CONSTRAINT "RegulatoryTask_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "RegulatoryRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegulatoryTask" ADD CONSTRAINT "RegulatoryTask_obligationId_fkey" FOREIGN KEY ("obligationId") REFERENCES "Obligation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "VendorInvitation" ADD CONSTRAINT "VendorInvitation_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorRecord" ADD CONSTRAINT "VendorRecord_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BenchmarkRun" ADD CONSTRAINT "BenchmarkRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LicenseEntitlement" ADD CONSTRAINT "LicenseEntitlement_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
