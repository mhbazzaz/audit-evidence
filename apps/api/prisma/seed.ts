import { PrismaClient } from '@prisma/client';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../src/domain/permissions';

const prisma = new PrismaClient();

const USERS = [
  {
    keycloakSub: '11111111-1111-1111-1111-111111111111',
    email: 'admin@demobank.example',
    displayName: 'Nadia Rahman',
    role: 'Administrator',
  },
  {
    keycloakSub: '22222222-2222-2222-2222-222222222222',
    email: 'auditor@demobank.example',
    displayName: 'Leila Haddad',
    role: 'Audit Manager',
  },
  {
    keycloakSub: '33333333-3333-3333-3333-333333333333',
    email: 'reviewer@demobank.example',
    displayName: 'Omar Farouk',
    role: 'Reviewer',
  },
  {
    keycloakSub: '44444444-4444-4444-4444-444444444444',
    email: 'owner@demobank.example',
    displayName: 'Samira Nouri',
    role: 'Evidence Owner',
  },
];

async function main() {
  const organization = await prisma.organization.upsert({
    where: { slug: 'demo-bank' },
    update: { name: 'Demo Bank' },
    create: { name: 'Demo Bank', slug: 'demo-bank' },
  });

  for (const code of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description: code },
    });
  }
  const permissions = await prisma.permission.findMany();
  const permissionByCode = Object.fromEntries(permissions.map((item) => [item.code, item.id]));

  const roles: Record<string, string> = {};
  for (const [name, codes] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { organizationId_name: { organizationId: organization.id, name } },
      update: {},
      create: { organizationId: organization.id, name, system: true, description: `${name} role` },
    });
    roles[name] = role.id;
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: codes.map((code) => ({ roleId: role.id, permissionId: permissionByCode[code] })),
    });
  }

  const userIds: Record<string, string> = {};
  for (const item of USERS) {
    const user = await prisma.user.upsert({
      where: { keycloakSub: item.keycloakSub },
      update: { displayName: item.displayName, email: item.email, organizationId: organization.id },
      create: {
        organizationId: organization.id,
        keycloakSub: item.keycloakSub,
        email: item.email,
        displayName: item.displayName,
      },
    });
    userIds[item.role] = user.id;
    await prisma.userRole.deleteMany({ where: { userId: user.id } });
    await prisma.userRole.create({ data: { userId: user.id, roleId: roles[item.role] } });
  }

  const root = await prisma.organizationUnit.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'ROOT' } },
    update: { name: organization.name },
    create: { organizationId: organization.id, code: 'ROOT', name: organization.name },
  });
  await prisma.organizationUnit.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'TECH' } },
    update: { name: 'Technology Operations', parentId: root.id },
    create: { organizationId: organization.id, code: 'TECH', name: 'Technology Operations', parentId: root.id },
  });
  for (const classification of [
    { code: 'PUBLIC', name: 'Public', rank: 10 },
    { code: 'INTERNAL', name: 'Internal', rank: 30 },
    { code: 'CONFIDENTIAL', name: 'Confidential', rank: 60 },
    { code: 'RESTRICTED', name: 'Restricted', rank: 90 },
  ]) {
    await prisma.dataClassification.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: classification.code } },
      update: { name: classification.name, rank: classification.rank },
      create: { organizationId: organization.id, ...classification },
    });
  }
  for (const userId of Object.values(userIds)) {
    await prisma.user.update({ where: { id: userId }, data: { primaryUnitId: root.id, clearanceRank: 100 } });
    await prisma.unitMembership.upsert({
      where: { userId_unitId: { userId, unitId: root.id } },
      update: {},
      create: { userId, unitId: root.id },
    });
  }
  await prisma.document.updateMany({ where: { organizationId: organization.id, unitId: null }, data: { unitId: root.id } });
  await prisma.evidence.updateMany({ where: { organizationId: organization.id, unitId: null }, data: { unitId: root.id } });
  await prisma.audit.updateMany({ where: { organizationId: organization.id, unitId: null }, data: { unitId: root.id } });
  await prisma.finding.updateMany({ where: { organizationId: organization.id, unitId: null }, data: { unitId: root.id } });

  const iso27001 = await prisma.standard.upsert({
    where: { organizationId_code_version: { organizationId: organization.id, code: 'ISO27001', version: '2022' } },
    update: {},
    create: {
      organizationId: organization.id,
      code: 'ISO27001',
      name: 'ISO/IEC 27001',
      version: '2022',
      description: 'Information security management system requirements used by Demo Bank.',
    },
  });
  const iso22301 = await prisma.standard.upsert({
    where: { organizationId_code_version: { organizationId: organization.id, code: 'ISO22301', version: '2019' } },
    update: {},
    create: {
      organizationId: organization.id,
      code: 'ISO22301',
      name: 'ISO 22301',
      version: '2019',
      description: 'Business continuity management requirements for Demo Bank operations.',
    },
  });

  const requirements = [
    { standardId: iso27001.id, code: 'A.5.1', title: 'Policies for information security', description: 'Management direction for information security is defined and approved.' },
    { standardId: iso27001.id, code: 'A.8.8', title: 'Management of technical vulnerabilities', description: 'Technical vulnerabilities are identified, evaluated, and treated.' },
    { standardId: iso27001.id, code: 'A.5.30', title: 'ICT readiness for business continuity', description: 'ICT readiness is planned and tested against continuity objectives.' },
    { standardId: iso22301.id, code: '8.4', title: 'Business continuity plans', description: 'Documented procedures restore critical banking services.' },
  ];
  const requirementIds: Record<string, string> = {};
  for (const item of requirements) {
    const requirement = await prisma.requirement.upsert({
      where: { standardId_code: { standardId: item.standardId, code: item.code } },
      update: { title: item.title, description: item.description },
      create: { ...item, organizationId: organization.id },
    });
    requirementIds[item.code] = requirement.id;
  }

  const controls = [
    {
      standardId: iso27001.id,
      code: 'CTL-ISMS-01',
      title: 'Information security policy approval',
      description: 'The board-approved information security policy is current and communicated.',
      requirement: 'A.5.1',
    },
    {
      standardId: iso27001.id,
      code: 'CTL-VULN-02',
      title: 'Vulnerability scanning of internet-facing systems',
      description: 'Internet-facing banking systems are scanned and critical findings remediated.',
      requirement: 'A.8.8',
    },
    {
      standardId: iso27001.id,
      code: 'CTL-BCP-03',
      title: 'Core banking disaster recovery test',
      description: 'Disaster recovery for core banking is tested at least annually.',
      requirement: 'A.5.30',
    },
    {
      standardId: iso22301.id,
      code: 'CTL-BCM-04',
      title: 'Branch cash operations continuity plan',
      description: 'Branch cash operations can continue during a site disruption.',
      requirement: '8.4',
    },
  ];

  const controlIds: Record<string, string> = {};
  for (const item of controls) {
    const control = await prisma.control.upsert({
      where: { standardId_code: { standardId: item.standardId, code: item.code } },
      update: { title: item.title, description: item.description },
      create: {
        organizationId: organization.id,
        standardId: item.standardId,
        code: item.code,
        title: item.title,
        description: item.description,
      },
    });
    controlIds[item.code] = control.id;
    await prisma.controlRequirement.upsert({
      where: {
        controlId_requirementId: { controlId: control.id, requirementId: requirementIds[item.requirement] },
      },
      update: {},
      create: { controlId: control.id, requirementId: requirementIds[item.requirement] },
    });
  }

  const policyText =
    'Demo Bank Information Security Policy version 4.2. Approved by the Board Risk Committee on 12 March 2026. The policy defines ownership of information security, acceptable use, and annual review. Control CTL-ISMS-01 is evidenced by this approval minute and the published policy.';
  const scanText =
    'External vulnerability scan report for Demo Bank internet banking, 2 November 2026. Two medium findings remain open on the statement download service. No critical findings. Next scan scheduled for 2 February 2027.';

  async function upsertDocument(title: string, text: string, fileName: string) {
    const existing = await prisma.document.findFirst({ where: { organizationId: organization.id, title } });
    if (existing) return existing;
    return prisma.document.create({
      data: {
        organizationId: organization.id,
        title,
        status: 'READY',
        unitId: root.id,
        versions: {
          create: {
            version: 1,
            fileName,
            mimeType: 'text/plain',
            sizeBytes: Buffer.byteLength(text),
            storageKey: `seed/${fileName}`,
            checksum: 'seed',
            extractedText: text,
            pageCount: 1,
            status: 'READY',
            chunks: { create: { chunkIndex: 0, page: 1, content: text } },
          },
        },
      },
    });
  }

  const policyDoc = await upsertDocument('Information Security Policy 4.2', policyText, 'isms-policy-4.2.txt');
  const scanDoc = await upsertDocument('Internet Banking Vulnerability Scan Q4 2026', scanText, 'vuln-scan-q4-2026.txt');

  async function upsertEvidence(title: string, status: 'APPROVED' | 'UNDER_REVIEW' | 'DRAFT', controlCode: string, documentId: string, validUntil?: Date) {
    const existing = await prisma.evidence.findFirst({ where: { organizationId: organization.id, title } });
    if (existing) return existing;
    return prisma.evidence.create({
      data: {
        organizationId: organization.id,
        title,
        description: title,
        status,
        ownerId: userIds['Evidence Owner'],
        unitId: root.id,
        validUntil,
        controls: { create: { controlId: controlIds[controlCode] } },
        documents: { create: { documentId } },
        history: { create: { toStatus: status, comment: 'Seeded' } },
      },
    });
  }

  async function pinSeedSubmission(evidenceId: string, status: 'APPROVED' | 'UNDER_REVIEW' | 'DRAFT') {
    if (status === 'DRAFT') return;
    const existing = await prisma.evidenceSubmission.findFirst({
      where: { evidenceId },
      include: { documents: true },
    });
    if (existing) {
      const seedOnly = existing.documents.every((document) => document.checksum === 'seed' && document.version === 1);
      if (seedOnly) {
        await prisma.evidenceSubmission.update({
          where: { id: existing.id },
          data: { integrity: 'PINNED' },
        });
      }
      await prisma.evidence.update({ where: { id: evidenceId }, data: { currentSubmissionId: existing.id } });
      return;
    }
    const evidence = await prisma.evidence.findFirstOrThrow({
      where: { id: evidenceId },
      include: {
        documents: { include: { document: { include: { versions: true } } } },
        controls: { include: { control: { include: { standard: true } } } },
      },
    });
    const submission = await prisma.evidenceSubmission.create({
      data: {
        organizationId: organization.id,
        evidenceId,
        revision: 1,
        submittedById: userIds['Evidence Owner'],
        integrity: 'PINNED',
        reviewDecision: status === 'APPROVED' ? 'APPROVED' : null,
        reviewedAt: status === 'APPROVED' ? new Date() : null,
        documents: {
          create: evidence.documents.map((row) => {
            const version = row.document.versions.find((item) => item.version === row.document.currentVersion) ?? row.document.versions[0];
            return {
              documentId: row.document.id,
              documentVersionId: version.id,
              documentTitle: row.document.title,
              version: version.version,
              fileName: version.fileName,
              mimeType: version.mimeType,
              sizeBytes: version.sizeBytes,
              storageKey: version.storageKey,
              checksum: version.checksum,
            };
          }),
        },
        controls: {
          create: evidence.controls.map((row) => ({
            controlId: row.control.id,
            controlCode: row.control.code,
            controlTitle: row.control.title,
            standardId: row.control.standard.id,
            standardCode: row.control.standard.code,
            standardVersion: row.control.standard.version,
          })),
        },
      },
    });
    await prisma.evidence.update({ where: { id: evidenceId }, data: { currentSubmissionId: submission.id } });
  }

  const policyEvidence = await upsertEvidence(
    'Board-approved ISMS policy pack',
    'APPROVED',
    'CTL-ISMS-01',
    policyDoc.id,
    new Date('2027-03-12'),
  );
  await pinSeedSubmission(policyEvidence.id, 'APPROVED');
  const scanEvidence = await upsertEvidence(
    'Q4 2026 internet banking vulnerability scan',
    'UNDER_REVIEW',
    'CTL-VULN-02',
    scanDoc.id,
    new Date('2027-02-02'),
  );
  await pinSeedSubmission(scanEvidence.id, 'UNDER_REVIEW');

  const existingMonitoring = await prisma.audit.findFirst({
    where: { organizationId: organization.id, name: 'Continuous monitoring' },
  });
  if (!existingMonitoring) {
    await prisma.audit.create({
      data: {
        organizationId: organization.id,
        name: 'Continuous monitoring',
        scope: 'Authorized engagement for automated control-test findings.',
        ownerId: userIds['Audit Manager'],
        unitId: root.id,
        status: 'IN_PROGRESS',
        startsOn: new Date('2026-01-01'),
        endsOn: new Date('2027-12-31'),
      },
    });
  }

  const existingAudit = await prisma.audit.findFirst({
    where: { organizationId: organization.id, name: '2026 ISO 27001 surveillance audit' },
  });
  const audit =
    existingAudit ??
    (await prisma.audit.create({
      data: {
        organizationId: organization.id,
        name: '2026 ISO 27001 surveillance audit',
        scope: 'Information security controls for internet banking, vulnerability management, and ICT continuity.',
        ownerId: userIds['Audit Manager'],
        unitId: root.id,
        status: 'FIELDWORK',
        startsOn: new Date('2026-11-01'),
        endsOn: new Date('2027-01-31'),
        standards: { create: [{ standardId: iso27001.id }] },
        controls: {
          create: [
            { controlId: controlIds['CTL-ISMS-01'] },
            { controlId: controlIds['CTL-VULN-02'] },
            { controlId: controlIds['CTL-BCP-03'] },
          ],
        },
      },
    }));

  const existingRequest = await prisma.auditRequest.findFirst({ where: { auditId: audit.id } });
  if (!existingRequest) {
    await prisma.auditRequest.create({
      data: {
        organizationId: organization.id,
        auditId: audit.id,
        controlId: controlIds['CTL-BCP-03'],
        evidenceNeeded: 'Latest core banking disaster recovery test report and issues log.',
        ownerId: userIds['Evidence Owner'],
        dueDate: new Date('2027-01-15'),
        status: 'OPEN',
      },
    });
  }

  const existingFinding = await prisma.finding.findFirst({ where: { auditId: audit.id } });
  if (!existingFinding) {
    const finding = await prisma.finding.create({
      data: {
        organizationId: organization.id,
        auditId: audit.id,
        controlId: controlIds['CTL-BCP-03'],
        evidenceId: policyEvidence.id,
        severity: 'HIGH',
        description: 'No 2026 disaster recovery test report is on file for core banking.',
        recommendation: 'Run the annual recovery test and attach the signed report before the audit closes.',
        ownerId: userIds['Evidence Owner'],
        unitId: root.id,
        dueDate: new Date('2027-01-20'),
        status: 'OPEN',
      },
    });
    await prisma.remediation.create({
      data: {
        findingId: finding.id,
        action: 'Schedule and execute the core banking disaster recovery test with Technology Operations.',
        ownerId: userIds['Evidence Owner'],
        dueDate: new Date('2027-01-18'),
        status: 'OPEN',
      },
    });
  }

  await prisma.slaPolicy.upsert({
    where: { organizationId_name_revision: { organizationId: organization.id, name: 'Default request SLA', revision: 1 } },
    update: { active: true },
    create: {
      organizationId: organization.id,
      name: 'Default request SLA',
      revision: 1,
      appliesTo: 'REQUEST',
      hours: 72,
    },
  });
  const privilegedDoc = await upsertDocument(
    'Privileged access review Q4 2026',
    'Demo Bank privileged access review for Q4 2026. All administrator accounts were recertified by Technology Operations. Control CC-PRIV-01 is evidenced by this review.',
    'privileged-access-q4-2026.txt',
  );
  const privilegedEvidence = await upsertEvidence(
    'Q4 2026 privileged access review',
    'APPROVED',
    'CTL-ISMS-01',
    privilegedDoc.id,
    new Date('2027-03-31'),
  );
  await pinSeedSubmission(privilegedEvidence.id, 'APPROVED');
  const common = await prisma.commonControl.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'CC-PRIV-01' } },
    update: { title: 'Privileged access review' },
    create: {
      organizationId: organization.id,
      code: 'CC-PRIV-01',
      title: 'Privileged access review',
      description: 'Quarterly recertification of administrator accounts.',
    },
  });
  await prisma.commonControlEvidence.upsert({
    where: { commonControlId_evidenceId: { commonControlId: common.id, evidenceId: privilegedEvidence.id } },
    update: {},
    create: { commonControlId: common.id, evidenceId: privilegedEvidence.id },
  });
  for (const target of [
    { controlId: controlIds['CTL-VULN-02'], rationale: 'Privileged review supports vulnerability administration on ISO 27001.' },
    { controlId: controlIds['CTL-BCM-04'], rationale: 'Privileged review supports continuity administration on ISO 22301.' },
  ]) {
    const existing = await prisma.frameworkMapping.findFirst({
      where: { organizationId: organization.id, commonControlId: common.id, targetControlId: target.controlId, revision: 1 },
    });
    if (!existing) {
      const control = await prisma.control.findFirstOrThrow({ where: { id: target.controlId } });
      await prisma.frameworkMapping.create({
        data: {
          organizationId: organization.id,
          commonControlId: common.id,
          targetStandardId: control.standardId,
          targetControlId: control.id,
          strength: 'FULL',
          status: 'APPROVED',
          applicability: 'APPLICABLE',
          rationale: target.rationale,
          confidence: 80,
          origin: 'SEED',
          reviewerId: userIds.Reviewer,
          reviewedAt: new Date(),
          revision: 1,
        },
      });
    }
  }

  await prisma.qualityRubric.upsert({
    where: { organizationId_name_revision: { organizationId: organization.id, name: 'Default evidence quality', revision: 1 } },
    update: { active: true },
    create: {
      organizationId: organization.id,
      name: 'Default evidence quality',
      revision: 1,
      weights: { relevance: 20, completeness: 20, freshness: 20, authenticity: 20, coverage: 20 },
    },
  });

  console.log('Seeded Demo Bank');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
