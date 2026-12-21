ALTER TABLE "AuditRequest" ADD COLUMN "originalDueDate" TIMESTAMP(3);
ALTER TABLE "AuditRequest" ADD COLUMN "restricted" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "AuditRequest" ADD COLUMN "currentResponseId" UUID;
ALTER TABLE "AuditRequest" ADD COLUMN "pausedUntil" TIMESTAMP(3);
UPDATE "AuditRequest" SET "originalDueDate" = "dueDate" WHERE "originalDueDate" IS NULL;
UPDATE "AuditRequest" SET "status" = 'IN_PROGRESS' WHERE "status" = 'OVERDUE';

ALTER TABLE "AuditRequestComment" ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'PUBLIC';

CREATE TABLE "AuditRequestResponse" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "authorId" UUID NOT NULL,
    "notes" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "decidedById" UUID,
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditRequestResponse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RequestResponseDocument" (
    "responseId" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,
    CONSTRAINT "RequestResponseDocument_pkey" PRIMARY KEY ("responseId","evidenceId")
);

CREATE TABLE "AuditRequestExtension" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "requestedBy" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "proposedDue" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "decidedById" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditRequestExtension_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditRequestEvent" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "actorId" UUID,
    "type" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditRequestEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SlaPolicy" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "appliesTo" TEXT NOT NULL,
    "severity" TEXT,
    "hours" INTEGER NOT NULL,
    "reminderHours" INTEGER NOT NULL DEFAULT 24,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Tehran',
    "weekendDays" TEXT NOT NULL DEFAULT '4,5',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SlaPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Holiday" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SlaReminder" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "policyId" UUID NOT NULL,
    "obligationType" TEXT NOT NULL,
    "obligationId" UUID NOT NULL,
    "threshold" TEXT NOT NULL,
    "recipientId" UUID NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SlaReminder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QualityRubric" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "weights" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QualityRubric_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EvidenceAssessment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "evidenceId" UUID NOT NULL,
    "submissionId" UUID,
    "rubricId" UUID NOT NULL,
    "assessorId" UUID NOT NULL,
    "scores" JSONB NOT NULL,
    "weightedMean" DOUBLE PRECISION,
    "complete" BOOLEAN NOT NULL,
    "overrideReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EvidenceAssessment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReportSnapshot" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "persona" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "payload" JSONB NOT NULL,
    "calculationRev" INTEGER NOT NULL DEFAULT 1,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReportSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuditRequestResponse_requestId_revision_key" ON "AuditRequestResponse"("requestId", "revision");
CREATE UNIQUE INDEX "SlaPolicy_organizationId_name_revision_key" ON "SlaPolicy"("organizationId", "name", "revision");
CREATE UNIQUE INDEX "Holiday_organizationId_day_key" ON "Holiday"("organizationId", "day");
CREATE UNIQUE INDEX "SlaReminder_organizationId_obligationType_obligationId_policyId_threshold_recipientId_key" ON "SlaReminder"("organizationId", "obligationType", "obligationId", "policyId", "threshold", "recipientId");
CREATE UNIQUE INDEX "QualityRubric_organizationId_name_revision_key" ON "QualityRubric"("organizationId", "name", "revision");
CREATE INDEX "EvidenceAssessment_evidenceId_createdAt_idx" ON "EvidenceAssessment"("evidenceId", "createdAt");

ALTER TABLE "AuditRequestResponse" ADD CONSTRAINT "AuditRequestResponse_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AuditRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequestResponseDocument" ADD CONSTRAINT "RequestResponseDocument_responseId_fkey" FOREIGN KEY ("responseId") REFERENCES "AuditRequestResponse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RequestResponseDocument" ADD CONSTRAINT "RequestResponseDocument_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AuditRequestExtension" ADD CONSTRAINT "AuditRequestExtension_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AuditRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditRequestEvent" ADD CONSTRAINT "AuditRequestEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AuditRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SlaPolicy" ADD CONSTRAINT "SlaPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SlaReminder" ADD CONSTRAINT "SlaReminder_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "SlaPolicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QualityRubric" ADD CONSTRAINT "QualityRubric_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceAssessment" ADD CONSTRAINT "EvidenceAssessment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceAssessment" ADD CONSTRAINT "EvidenceAssessment_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "Evidence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceAssessment" ADD CONSTRAINT "EvidenceAssessment_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "QualityRubric"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReportSnapshot" ADD CONSTRAINT "ReportSnapshot_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "SlaPolicy" ("id", "organizationId", "name", "revision", "appliesTo", "hours", "reminderHours", "timezone", "weekendDays", "active", "createdAt")
SELECT gen_random_uuid(), o."id", 'Default request SLA', 1, 'REQUEST', 72, 24, o."timezone", '4,5', true, CURRENT_TIMESTAMP
FROM "Organization" o
WHERE NOT EXISTS (
  SELECT 1 FROM "SlaPolicy" p WHERE p."organizationId" = o."id" AND p."name" = 'Default request SLA' AND p."revision" = 1
);

INSERT INTO "QualityRubric" ("id", "organizationId", "name", "revision", "weights", "active", "createdAt")
SELECT gen_random_uuid(), o."id", 'Default evidence quality', 1,
  '{"relevance":20,"completeness":20,"freshness":20,"authenticity":20,"coverage":20}'::jsonb,
  true, CURRENT_TIMESTAMP
FROM "Organization" o
WHERE NOT EXISTS (
  SELECT 1 FROM "QualityRubric" r WHERE r."organizationId" = o."id" AND r."name" = 'Default evidence quality' AND r."revision" = 1
);
