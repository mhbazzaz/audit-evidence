CREATE TABLE "ScoringMatrix" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "formula" TEXT NOT NULL DEFAULT 'LIKELIHOOD_X_IMPACT',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScoringMatrix_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Risk" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "ownerId" UUID NOT NULL,
    "unitId" UUID,
    "assetId" UUID,
    "controlId" UUID,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reviewDueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Risk_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RiskAssessment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "riskId" UUID NOT NULL,
    "matrixId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "likelihood" INTEGER NOT NULL,
    "impact" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "justification" TEXT NOT NULL,
    "actorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RiskAssessment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RiskTreatment" (
    "id" UUID NOT NULL,
    "riskId" UUID NOT NULL,
    "strategy" TEXT NOT NULL,
    "plan" TEXT NOT NULL,
    "ownerId" UUID NOT NULL,
    "cost" INTEGER,
    "dueDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RiskTreatment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "RiskAcceptance" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "riskId" UUID NOT NULL,
    "residualScore" INTEGER NOT NULL,
    "appetite" INTEGER NOT NULL,
    "rationale" TEXT NOT NULL,
    "compensating" TEXT,
    "acceptedById" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "escalatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RiskAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WorkflowDefinition" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "engine" TEXT NOT NULL DEFAULT 'local',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkflowDefinition_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WorkflowDefinitionRevision" (
    "id" UUID NOT NULL,
    "definitionId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "graph" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkflowDefinitionRevision_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DesignedWorkflowInstance" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "businessKey" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "remoteState" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DesignedWorkflowInstance_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DesignedWorkflowTask" (
    "id" UUID NOT NULL,
    "instanceId" UUID NOT NULL,
    "stepId" TEXT NOT NULL,
    "assigneeId" UUID,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "completedById" UUID,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "DesignedWorkflowTask_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AuditUniverseItem" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unitId" UUID,
    "assetId" UUID,
    "inherentScore" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditUniverseItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AnnualPlan" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "capacityHours" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnnualPlan_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlanEngagement" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "universeItemId" UUID,
    "name" TEXT NOT NULL,
    "hours" INTEGER NOT NULL,
    "ownerId" UUID NOT NULL,
    "startsOn" TIMESTAMP(3) NOT NULL,
    "endsOn" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlanEngagement_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SamplePlan" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "auditId" UUID,
    "method" TEXT NOT NULL,
    "seed" TEXT NOT NULL,
    "population" JSONB NOT NULL,
    "sampleSize" INTEGER NOT NULL,
    "selected" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SamplePlan_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WorkInterval" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "auditId" UUID,
    "stage" TEXT NOT NULL,
    "eligibleIds" JSONB NOT NULL,
    "actingUserId" UUID,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "elapsedMinutes" INTEGER NOT NULL DEFAULT 0,
    "completion" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "WorkInterval_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ScoringMatrix_organizationId_name_revision_key" ON "ScoringMatrix"("organizationId", "name", "revision");
CREATE UNIQUE INDEX "Risk_organizationId_code_key" ON "Risk"("organizationId", "code");
CREATE INDEX "Risk_organizationId_status_idx" ON "Risk"("organizationId", "status");
CREATE INDEX "RiskAssessment_riskId_kind_createdAt_idx" ON "RiskAssessment"("riskId", "kind", "createdAt");
CREATE INDEX "RiskAcceptance_organizationId_expiresAt_idx" ON "RiskAcceptance"("organizationId", "expiresAt");
CREATE UNIQUE INDEX "WorkflowDefinition_organizationId_code_key" ON "WorkflowDefinition"("organizationId", "code");
CREATE UNIQUE INDEX "WorkflowDefinitionRevision_definitionId_revision_key" ON "WorkflowDefinitionRevision"("definitionId", "revision");
CREATE UNIQUE INDEX "DesignedWorkflowInstance_organizationId_businessKey_key" ON "DesignedWorkflowInstance"("organizationId", "businessKey");
CREATE UNIQUE INDEX "DesignedWorkflowTask_instanceId_stepId_key" ON "DesignedWorkflowTask"("instanceId", "stepId");
CREATE UNIQUE INDEX "AuditUniverseItem_organizationId_code_key" ON "AuditUniverseItem"("organizationId", "code");
CREATE UNIQUE INDEX "AnnualPlan_organizationId_year_key" ON "AnnualPlan"("organizationId", "year");

ALTER TABLE "ScoringMatrix" ADD CONSTRAINT "ScoringMatrix_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Risk" ADD CONSTRAINT "Risk_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RiskAssessment" ADD CONSTRAINT "RiskAssessment_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RiskAssessment" ADD CONSTRAINT "RiskAssessment_matrixId_fkey" FOREIGN KEY ("matrixId") REFERENCES "ScoringMatrix"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RiskTreatment" ADD CONSTRAINT "RiskTreatment_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RiskAcceptance" ADD CONSTRAINT "RiskAcceptance_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "Risk"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkflowDefinition" ADD CONSTRAINT "WorkflowDefinition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkflowDefinitionRevision" ADD CONSTRAINT "WorkflowDefinitionRevision_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "WorkflowDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DesignedWorkflowInstance" ADD CONSTRAINT "DesignedWorkflowInstance_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "WorkflowDefinitionRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DesignedWorkflowTask" ADD CONSTRAINT "DesignedWorkflowTask_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "DesignedWorkflowInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditUniverseItem" ADD CONSTRAINT "AuditUniverseItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AnnualPlan" ADD CONSTRAINT "AnnualPlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PlanEngagement" ADD CONSTRAINT "PlanEngagement_planId_fkey" FOREIGN KEY ("planId") REFERENCES "AnnualPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
