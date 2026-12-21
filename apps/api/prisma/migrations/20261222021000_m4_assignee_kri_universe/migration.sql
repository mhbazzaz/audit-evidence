ALTER TABLE "DesignedWorkflowTask" ALTER COLUMN "assigneeId" TYPE TEXT USING "assigneeId"::text;

ALTER TABLE "AuditUniverseItem" ADD COLUMN "riskId" UUID;

CREATE TABLE "KriDefinition" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KriDefinition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "KriObservation" (
    "id" UUID NOT NULL,
    "kriId" UUID NOT NULL,
    "value" INTEGER NOT NULL,
    "observedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KriObservation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "KriDefinition_organizationId_code_key" ON "KriDefinition"("organizationId", "code");
CREATE INDEX "KriObservation_kriId_observedAt_idx" ON "KriObservation"("kriId", "observedAt");

ALTER TABLE "KriDefinition" ADD CONSTRAINT "KriDefinition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KriObservation" ADD CONSTRAINT "KriObservation_kriId_fkey" FOREIGN KEY ("kriId") REFERENCES "KriDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditUniverseItem" ADD CONSTRAINT "AuditUniverseItem_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE SET NULL ON UPDATE CASCADE;
