CREATE TYPE "CollectionRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'INTERRUPTED');
CREATE TYPE "ControlTestResult" AS ENUM ('PASS', 'FAIL', 'UNKNOWN', 'ERROR', 'NOT_APPLICABLE');

ALTER TABLE "Finding" ADD COLUMN "ruleId" UUID;
ALTER TABLE "Finding" ADD COLUMN "monitoringKey" TEXT;
ALTER TABLE "Finding" ADD COLUMN "assetKey" TEXT;
CREATE UNIQUE INDEX "Finding_organizationId_monitoringKey_key" ON "Finding"("organizationId", "monitoringKey");

CREATE TABLE "ConnectorInstance" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "adapterCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "credentialRef" TEXT NOT NULL,
    "destinations" JSONB NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Tehran',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "fixtureMode" BOOLEAN NOT NULL DEFAULT true,
    "configRevision" INTEGER NOT NULL DEFAULT 1,
    "cursor" TEXT,
    "lastSuccessAt" TIMESTAMP(3),
    "freshnessDeadline" TIMESTAMP(3),
    "lastError" TEXT,
    "disconnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ConnectorInstance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Collector" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    CONSTRAINT "Collector_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CollectionSchedule" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "connectorId" UUID NOT NULL,
    "intervalHours" INTEGER NOT NULL DEFAULT 24,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "nextRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CollectionSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CollectionRun" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "connectorId" UUID NOT NULL,
    "status" "CollectionRunStatus" NOT NULL DEFAULT 'QUEUED',
    "cursorBefore" TEXT,
    "cursorAfter" TEXT,
    "pages" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "replayOfId" UUID,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "CollectionRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CollectionArtifact" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "connectorId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "sourceRevision" TEXT NOT NULL,
    "sourceTimestamp" TIMESTAMP(3) NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checksum" TEXT NOT NULL,
    "adapterVersion" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "evidenceId" UUID,
    "reusedBytes" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "CollectionArtifact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ControlTestRule" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "evaluator" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "controlId" UUID,
    "adapterCode" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ControlTestRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ControlTestRun" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "ruleRevision" INTEGER NOT NULL,
    "result" "ControlTestResult" NOT NULL,
    "inputs" JSONB NOT NULL,
    "denominator" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "findingId" UUID,
    CONSTRAINT "ControlTestRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ControlException" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "rationale" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ControlException_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ConnectorInstance_organizationId_name_key" ON "ConnectorInstance"("organizationId", "name");
CREATE INDEX "ConnectorInstance_organizationId_adapterCode_idx" ON "ConnectorInstance"("organizationId", "adapterCode");
CREATE UNIQUE INDEX "Collector_organizationId_name_key" ON "Collector"("organizationId", "name");
CREATE INDEX "CollectionSchedule_organizationId_enabled_nextRunAt_idx" ON "CollectionSchedule"("organizationId", "enabled", "nextRunAt");
CREATE INDEX "CollectionRun_organizationId_startedAt_idx" ON "CollectionRun"("organizationId", "startedAt");
CREATE UNIQUE INDEX "CollectionArtifact_organizationId_connectorId_source_sourceRevision_key" ON "CollectionArtifact"("organizationId", "connectorId", "source", "sourceRevision");
CREATE INDEX "CollectionArtifact_runId_idx" ON "CollectionArtifact"("runId");
CREATE UNIQUE INDEX "ControlTestRule_organizationId_code_revision_key" ON "ControlTestRule"("organizationId", "code", "revision");
CREATE INDEX "ControlTestRun_organizationId_ruleId_executedAt_idx" ON "ControlTestRun"("organizationId", "ruleId", "executedAt");
CREATE INDEX "ControlException_organizationId_ruleId_expiresAt_idx" ON "ControlException"("organizationId", "ruleId", "expiresAt");

ALTER TABLE "ConnectorInstance" ADD CONSTRAINT "ConnectorInstance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Collector" ADD CONSTRAINT "Collector_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CollectionSchedule" ADD CONSTRAINT "CollectionSchedule_connectorId_fkey" FOREIGN KEY ("connectorId") REFERENCES "ConnectorInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CollectionRun" ADD CONSTRAINT "CollectionRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CollectionRun" ADD CONSTRAINT "CollectionRun_connectorId_fkey" FOREIGN KEY ("connectorId") REFERENCES "ConnectorInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CollectionArtifact" ADD CONSTRAINT "CollectionArtifact_connectorId_fkey" FOREIGN KEY ("connectorId") REFERENCES "ConnectorInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CollectionArtifact" ADD CONSTRAINT "CollectionArtifact_runId_fkey" FOREIGN KEY ("runId") REFERENCES "CollectionRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ControlTestRule" ADD CONSTRAINT "ControlTestRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ControlTestRun" ADD CONSTRAINT "ControlTestRun_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ControlTestRun" ADD CONSTRAINT "ControlTestRun_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "ControlTestRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ControlException" ADD CONSTRAINT "ControlException_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ControlException" ADD CONSTRAINT "ControlException_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "ControlTestRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
