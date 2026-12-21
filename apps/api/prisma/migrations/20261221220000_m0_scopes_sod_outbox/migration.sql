-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Asia/Tehran';
ALTER TABLE "Organization" ADD COLUMN "calendarPolicy" TEXT NOT NULL DEFAULT 'LOCALE';

ALTER TABLE "User" ADD COLUMN "clearanceRank" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "User" ADD COLUMN "primaryUnitId" UUID;

ALTER TABLE "Document" ADD COLUMN "unitId" UUID;
ALTER TABLE "Document" ADD COLUMN "classificationId" UUID;

ALTER TABLE "Evidence" ADD COLUMN "unitId" UUID;
ALTER TABLE "Evidence" ADD COLUMN "classificationId" UUID;

ALTER TABLE "Audit" ADD COLUMN "unitId" UUID;
ALTER TABLE "Audit" ADD COLUMN "classificationId" UUID;

ALTER TABLE "Finding" ADD COLUMN "unitId" UUID;
ALTER TABLE "Finding" ADD COLUMN "classificationId" UUID;

-- CreateTable
CREATE TABLE "OrganizationUnit" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "parentId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationUnit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UnitMembership" (
    "userId" UUID NOT NULL,
    "unitId" UUID NOT NULL,

    CONSTRAINT "UnitMembership_pkey" PRIMARY KEY ("userId","unitId")
);

CREATE TABLE "DataClassification" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "description" TEXT,

    CONSTRAINT "DataClassification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Asset" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "unitId" UUID,
    "classificationId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DelegatedScope" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "grantorId" UUID NOT NULL,
    "granteeId" UUID NOT NULL,
    "unitId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DelegatedScope_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApprovalSubstitute" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "principalId" UUID NOT NULL,
    "substituteId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalSubstitute_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutboxEvent" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "aggregateType" TEXT NOT NULL,
    "aggregateId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "actorId" UUID,
    "correlationId" TEXT,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "deadLetteredAt" TIMESTAMP(3),

    CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutboxDelivery" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "outboxEventId" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "consumer" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutboxDelivery_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "IdempotencyRecord" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdempotencyRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrganizationUnit_organizationId_code_key" ON "OrganizationUnit"("organizationId", "code");
CREATE INDEX "OrganizationUnit_organizationId_parentId_idx" ON "OrganizationUnit"("organizationId", "parentId");
CREATE UNIQUE INDEX "DataClassification_organizationId_code_key" ON "DataClassification"("organizationId", "code");
CREATE UNIQUE INDEX "Asset_organizationId_code_key" ON "Asset"("organizationId", "code");
CREATE INDEX "DelegatedScope_organizationId_granteeId_endsAt_idx" ON "DelegatedScope"("organizationId", "granteeId", "endsAt");
CREATE INDEX "ApprovalSubstitute_organizationId_substituteId_endsAt_idx" ON "ApprovalSubstitute"("organizationId", "substituteId", "endsAt");
CREATE UNIQUE INDEX "OutboxEvent_eventId_key" ON "OutboxEvent"("eventId");
CREATE INDEX "OutboxEvent_organizationId_publishedAt_createdAt_idx" ON "OutboxEvent"("organizationId", "publishedAt", "createdAt");
CREATE UNIQUE INDEX "OutboxDelivery_organizationId_consumer_eventId_key" ON "OutboxDelivery"("organizationId", "consumer", "eventId");
CREATE INDEX "OutboxDelivery_outboxEventId_idx" ON "OutboxDelivery"("outboxEventId");
CREATE UNIQUE INDEX "IdempotencyRecord_organizationId_key_key" ON "IdempotencyRecord"("organizationId", "key");

ALTER TABLE "OrganizationUnit" ADD CONSTRAINT "OrganizationUnit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrganizationUnit" ADD CONSTRAINT "OrganizationUnit_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UnitMembership" ADD CONSTRAINT "UnitMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UnitMembership" ADD CONSTRAINT "UnitMembership_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DataClassification" ADD CONSTRAINT "DataClassification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "DataClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DelegatedScope" ADD CONSTRAINT "DelegatedScope_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DelegatedScope" ADD CONSTRAINT "DelegatedScope_grantorId_fkey" FOREIGN KEY ("grantorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DelegatedScope" ADD CONSTRAINT "DelegatedScope_granteeId_fkey" FOREIGN KEY ("granteeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DelegatedScope" ADD CONSTRAINT "DelegatedScope_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalSubstitute" ADD CONSTRAINT "ApprovalSubstitute_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalSubstitute" ADD CONSTRAINT "ApprovalSubstitute_principalId_fkey" FOREIGN KEY ("principalId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ApprovalSubstitute" ADD CONSTRAINT "ApprovalSubstitute_substituteId_fkey" FOREIGN KEY ("substituteId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OutboxEvent" ADD CONSTRAINT "OutboxEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OutboxDelivery" ADD CONSTRAINT "OutboxDelivery_outboxEventId_fkey" FOREIGN KEY ("outboxEventId") REFERENCES "OutboxEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IdempotencyRecord" ADD CONSTRAINT "IdempotencyRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "User" ADD CONSTRAINT "User_primaryUnitId_fkey" FOREIGN KEY ("primaryUnitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Document" ADD CONSTRAINT "Document_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Document" ADD CONSTRAINT "Document_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "DataClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "DataClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Audit" ADD CONSTRAINT "Audit_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Audit" ADD CONSTRAINT "Audit_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "DataClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "OrganizationUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Finding" ADD CONSTRAINT "Finding_classificationId_fkey" FOREIGN KEY ("classificationId") REFERENCES "DataClassification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill a root unit, default classifications, memberships and record scopes.
INSERT INTO "OrganizationUnit" ("id", "organizationId", "parentId", "code", "name", "createdAt", "updatedAt")
SELECT gen_random_uuid(), o."id", NULL, 'ROOT', o."name", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Organization" o
WHERE NOT EXISTS (
  SELECT 1 FROM "OrganizationUnit" u WHERE u."organizationId" = o."id" AND u."code" = 'ROOT'
);

INSERT INTO "DataClassification" ("id", "organizationId", "code", "name", "rank", "description")
SELECT gen_random_uuid(), o."id", c.code, c.name, c.rank, c.description
FROM "Organization" o
CROSS JOIN (
  VALUES
    ('PUBLIC', 'Public', 10, 'Information approved for unrestricted internal use'),
    ('INTERNAL', 'Internal', 30, 'Operational information for organization staff'),
    ('CONFIDENTIAL', 'Confidential', 60, 'Sensitive audit and control information'),
    ('RESTRICTED', 'Restricted', 90, 'Highly restricted evidence and findings')
) AS c(code, name, rank, description)
WHERE NOT EXISTS (
  SELECT 1 FROM "DataClassification" d WHERE d."organizationId" = o."id" AND d."code" = c.code
);

UPDATE "User" u
SET "primaryUnitId" = root."id",
    "clearanceRank" = CASE WHEN u."clearanceRank" < 100 THEN u."clearanceRank" ELSE 100 END
FROM "OrganizationUnit" root
WHERE root."organizationId" = u."organizationId" AND root."code" = 'ROOT' AND u."primaryUnitId" IS NULL;

INSERT INTO "UnitMembership" ("userId", "unitId")
SELECT u."id", u."primaryUnitId"
FROM "User" u
WHERE u."primaryUnitId" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "UnitMembership" m WHERE m."userId" = u."id" AND m."unitId" = u."primaryUnitId"
  );

UPDATE "Document" d
SET "unitId" = root."id"
FROM "OrganizationUnit" root
WHERE root."organizationId" = d."organizationId" AND root."code" = 'ROOT' AND d."unitId" IS NULL;

UPDATE "Evidence" e
SET "unitId" = root."id"
FROM "OrganizationUnit" root
WHERE root."organizationId" = e."organizationId" AND root."code" = 'ROOT' AND e."unitId" IS NULL;

UPDATE "Audit" a
SET "unitId" = root."id"
FROM "OrganizationUnit" root
WHERE root."organizationId" = a."organizationId" AND root."code" = 'ROOT' AND a."unitId" IS NULL;

UPDATE "Finding" f
SET "unitId" = root."id"
FROM "OrganizationUnit" root
WHERE root."organizationId" = f."organizationId" AND root."code" = 'ROOT' AND f."unitId" IS NULL;
