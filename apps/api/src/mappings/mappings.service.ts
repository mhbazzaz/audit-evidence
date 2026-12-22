import { filtersFor } from '../access/filters';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ApplicabilityDecision, MappingStrength, Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuthUser } from '../auth/auth.types';
import { digestPayload, distinctCovered, mappingClosesGap } from '../domain/mapping';
import { FRAMEWORK_FIXTURES, fixtureByCode, type FrameworkFixture } from '../domain/framework-fixtures';
import { isApprovedAndCurrent } from '../domain/compliance';

@Injectable()
export class MappingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  fixtures() {
    return FRAMEWORK_FIXTURES.map((item) => ({
      code: item.code,
      version: item.version,
      name: item.name,
      provenance: item.provenance,
      edition: item.edition,
      requirementCount: item.requirements.length,
    }));
  }

  async listCommonControls(organizationId: string, query: { page?: string; pageSize?: string; q?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      ...(query.q
        ? { OR: [{ title: { contains: query.q, mode: 'insensitive' as const } }, { code: { contains: query.q, mode: 'insensitive' as const } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.commonControl.findMany({
        where,
        include: { _count: { select: { mappings: true, evidence: true } } },
        orderBy: { code: 'asc' },
        skip,
        take,
      }),
      this.prisma.commonControl.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async getCommonControl(organizationId: string, id: string) {
    const record = await this.prisma.commonControl.findFirst({
      where: { id, organizationId },
      include: {
        evidence: { include: { evidence: { select: { id: true, title: true, status: true, validUntil: true } } } },
        mappings: { include: { targetControl: true, targetStandard: true }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!record) throw new NotFoundException('Common control not found');
    return record;
  }

  async createCommonControl(user: AuthUser, body: { code: string; title: string; description?: string }) {
    if (!body.code?.trim() || !body.title?.trim()) throw new BadRequestException('Common control code and title are required');
    try {
      const record = await this.prisma.commonControl.create({
        data: {
          organizationId: user.organizationId,
          code: body.code.trim(),
          title: body.title.trim(),
          description: body.description?.trim() || null,
        },
      });
      await this.auditLog.record({
        organizationId: user.organizationId,
        actorId: user.id,
        action: 'common-control.create',
        resource: 'common-control',
        resourceId: record.id,
        after: record,
      });
      return record;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A common control with this code already exists');
      }
      throw error;
    }
  }

  async attachEvidence(user: AuthUser, commonControlId: string, evidenceId: string) {
    await this.getCommonControl(user.organizationId, commonControlId);
    const evidence = await this.prisma.evidence.findFirst({
      where: { id: evidenceId, organizationId: user.organizationId, deletedAt: null },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    await this.prisma.commonControlEvidence.upsert({
      where: { commonControlId_evidenceId: { commonControlId, evidenceId } },
      update: {},
      create: { commonControlId, evidenceId },
    });
    return this.getCommonControl(user.organizationId, commonControlId);
  }

  async createMapping(
    user: AuthUser,
    body: {
      commonControlId: string;
      targetControlId: string;
      strength: MappingStrength;
      applicability?: ApplicabilityDecision;
      rationale: string;
      confidence?: number;
      origin?: string;
      inferredFromMappingId?: string;
      validFrom?: string;
      validUntil?: string;
    },
  ) {
    if (!body.rationale?.trim()) throw new BadRequestException('A mapping rationale is required');
    if (!['FULL', 'PARTIAL', 'RELATED'].includes(body.strength)) throw new BadRequestException('Mapping strength is invalid');
    const common = await this.prisma.commonControl.findFirst({
      where: { id: body.commonControlId, organizationId: user.organizationId },
    });
    if (!common) throw new NotFoundException('Common control not found');
    const target = await this.prisma.control.findFirst({
      where: { id: body.targetControlId, organizationId: user.organizationId },
    });
    if (!target) throw new NotFoundException('Control not found');
    if (body.inferredFromMappingId) {
      const source = await this.prisma.frameworkMapping.findFirst({
        where: { id: body.inferredFromMappingId, organizationId: user.organizationId },
      });
      if (!source) throw new NotFoundException('Source mapping not found');
      const seen = new Set<string>([source.id]);
      let cursor = source.inferredFromMappingId;
      while (cursor) {
        if (seen.has(cursor) || cursor === body.inferredFromMappingId) {
          throw new BadRequestException('Circular mapping inference is not allowed');
        }
        seen.add(cursor);
        const next = await this.prisma.frameworkMapping.findFirst({
          where: { id: cursor, organizationId: user.organizationId },
          select: { inferredFromMappingId: true },
        });
        cursor = next?.inferredFromMappingId ?? null;
      }
    }
    const latest = await this.prisma.frameworkMapping.findFirst({
      where: {
        organizationId: user.organizationId,
        commonControlId: common.id,
        targetControlId: target.id,
      },
      orderBy: { revision: 'desc' },
    });
    const mapping = await this.prisma.frameworkMapping.create({
      data: {
        organizationId: user.organizationId,
        commonControlId: common.id,
        targetStandardId: target.standardId,
        targetControlId: target.id,
        strength: body.strength,
        applicability: body.applicability ?? 'APPLICABLE',
        rationale: body.rationale.trim(),
        confidence: Math.min(100, Math.max(0, body.confidence ?? 50)),
        origin: body.origin ?? 'MANUAL',
        inferredFromMappingId: body.inferredFromMappingId ?? null,
        validFrom: body.validFrom ? new Date(body.validFrom) : null,
        validUntil: body.validUntil ? new Date(body.validUntil) : null,
        revision: (latest?.revision ?? 0) + 1,
      },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'mapping.create',
      resource: 'framework-mapping',
      resourceId: mapping.id,
      after: mapping,
    });
    return mapping;
  }

  async approveMapping(user: AuthUser, id: string) {
    const mapping = await this.requireMapping(user.organizationId, id);
    if (mapping.status !== 'DRAFT') throw new ConflictException('Only a draft mapping can be approved');
    const updated = await this.prisma.frameworkMapping.update({
      where: { id },
      data: { status: 'APPROVED', reviewerId: user.id, reviewedAt: new Date() },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'mapping.approve',
      resource: 'framework-mapping',
      resourceId: id,
      after: updated,
    });
    return updated;
  }

  async retireMapping(user: AuthUser, id: string) {
    const mapping = await this.requireMapping(user.organizationId, id);
    if (mapping.status === 'RETIRED') return mapping;
    const updated = await this.prisma.frameworkMapping.update({
      where: { id },
      data: { status: 'RETIRED' },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'mapping.retire',
      resource: 'framework-mapping',
      resourceId: id,
      before: mapping,
      after: updated,
    });
    return updated;
  }

  async recordApplicability(
    user: AuthUser,
    body: { standardId: string; controlId?: string; decision: ApplicabilityDecision; rationale: string; validFrom?: string; validUntil?: string },
  ) {
    if (!body.rationale?.trim()) throw new BadRequestException('An applicability rationale is required');
    const standard = await this.prisma.standard.findFirst({ where: { id: body.standardId, organizationId: user.organizationId } });
    if (!standard) throw new NotFoundException('Standard not found');
    if (body.controlId) {
      const control = await this.prisma.control.findFirst({
        where: { id: body.controlId, organizationId: user.organizationId, standardId: standard.id },
      });
      if (!control) throw new NotFoundException('Control not found');
    }
    return this.prisma.applicabilityRecord.create({
      data: {
        organizationId: user.organizationId,
        standardId: standard.id,
        controlId: body.controlId ?? null,
        decision: body.decision,
        rationale: body.rationale.trim(),
        validFrom: body.validFrom ? new Date(body.validFrom) : null,
        validUntil: body.validUntil ? new Date(body.validUntil) : null,
        actorId: user.id,
      },
    });
  }

  async matrix(organizationId: string, query: { page?: string; pageSize?: string; standardId?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      ...(query.standardId ? { targetStandardId: query.standardId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.frameworkMapping.findMany({
        where,
        include: {
          commonControl: { select: { id: true, code: true, title: true } },
          targetControl: { select: { id: true, code: true, title: true } },
          targetStandard: { select: { id: true, code: true, version: true, name: true } },
        },
        orderBy: [{ targetStandardId: 'asc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.frameworkMapping.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async reuse(organizationId: string) {
    const evidence = await this.prisma.evidence.findMany({
      where: { organizationId, deletedAt: null, status: 'APPROVED' },
      include: {
        commonControls: { include: { commonControl: { include: { mappings: { where: { status: 'APPROVED' } } } } } },
        controls: { include: { control: { include: { standard: true } } } },
      },
    });
    const now = new Date();
    return evidence
      .map((item) => {
        const frameworks = new Set<string>();
        for (const link of item.controls) frameworks.add(`${link.control.standard.code}:${link.control.standard.version}`);
        for (const link of item.commonControls) {
          for (const mapping of link.commonControl.mappings) {
            if (mappingClosesGap(mapping, now, mapping.validUntil, mapping.validFrom) || mapping.strength !== 'FULL') {
              frameworks.add(mapping.targetStandardId);
            }
          }
        }
        return {
          evidenceId: item.id,
          title: item.title,
          nativeControls: item.controls.length,
          commonControls: item.commonControls.length,
          frameworkCount: frameworks.size,
          reused: frameworks.size >= 2,
        };
      })
      .filter((item) => item.commonControls > 0 || item.nativeControls > 0);
  }

  async coverage(organizationId: string, standardId?: string, locale: 'en' | 'fa' = 'en', user?: AuthUser) {
    const visible = user ? (await filtersFor(this.prisma, user)).evidence : { organizationId, deletedAt: null };
    const now = new Date();
    const controls = await this.prisma.control.findMany({
      where: { organizationId, ...(standardId ? { standardId } : {}), status: 'ACTIVE' },
      include: {
        standard: true,
        evidence: { where: { evidence: visible }, include: { evidence: true } },
        mappings: { where: { status: 'APPROVED' } },
        applicability: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    const commonEvidence = await this.prisma.commonControlEvidence.findMany({
      where: { commonControl: { organizationId }, evidence: visible },
      include: { evidence: true, commonControl: { include: { mappings: { where: { status: 'APPROVED' } } } } },
    });
    const inherited = new Map<string, boolean>();
    for (const row of commonEvidence) {
      if (!isApprovedAndCurrent(row.evidence.status, row.evidence.validUntil, now, row.evidence.validFrom)) continue;
      for (const mapping of row.commonControl.mappings) {
        if (mappingClosesGap(mapping, now, mapping.validUntil, mapping.validFrom)) inherited.set(mapping.targetControlId, true);
      }
    }
    const rows = controls.map((control) => {
      const applicable = control.applicability[0]?.decision !== 'NOT_APPLICABLE';
      const native = control.evidence.some((item) =>
        isApprovedAndCurrent(item.evidence.status, item.evidence.validUntil, now, item.evidence.validFrom),
      );
      const mapped = inherited.get(control.id) === true;
      const partialOnly =
        !native &&
        !mapped &&
        control.mappings.some((mapping) => mapping.strength === 'PARTIAL' && mapping.status === 'APPROVED' && (!mapping.validUntil || mapping.validUntil >= now) && (!mapping.validFrom || mapping.validFrom <= now));
      return {
        controlId: control.id,
        code: control.code,
        title: control.title,
        standard: `${control.standard.code} ${control.standard.version}`,
        applicable,
        nativeCovered: native,
        inheritedCovered: mapped,
        covered: applicable && (native || mapped),
        partialOnly,
      };
    });
    const applicable = rows.filter((row) => row.applicable);
    const nativeIds = applicable.filter((row) => row.nativeCovered).map((row) => row.controlId);
    const inheritedIds = applicable.filter((row) => row.inheritedCovered).map((row) => row.controlId);
    const covered = distinctCovered(nativeIds, inheritedIds);
    return {
      asOf: now.toISOString(),
      applicable: applicable.length,
      nativeCovered: nativeIds.length,
      inheritedCovered: inheritedIds.length,
      covered: covered.size,
      missing: applicable.length - covered.size,
      readiness: applicable.length === 0 ? null : covered.size / applicable.length,
      formula:
        locale === 'fa'
          ? 'کنترل‌های قابل‌اعمال متمایز که با شواهد تأییدشده بومی یا نگاشت کامل تأییدشده پوشش داده شده‌اند. نگاشت جزئی شکاف را نمی‌بندد.'
          : 'Distinct applicable controls covered by native approved evidence or an approved full mapping. Partial mappings do not close a gap.',
      rows,
    };
  }

  async impact(organizationId: string, code: string, fromVersion: string, toVersion: string) {
    const [from, to] = await Promise.all([
      this.prisma.standard.findFirst({
        where: { organizationId, code, version: fromVersion },
        include: { requirements: true, controls: true },
      }),
      this.prisma.standard.findFirst({
        where: { organizationId, code, version: toVersion },
        include: { requirements: true, controls: true },
      }),
    ]);
    if (!from || !to) throw new NotFoundException('Standard not found');
    const fromReq = new Set(from.requirements.map((item) => item.code));
    const toReq = new Set(to.requirements.map((item) => item.code));
    const mappings = await this.prisma.frameworkMapping.findMany({
      where: { organizationId, targetStandardId: { in: [from.id, to.id] } },
      include: { commonControl: true, targetControl: true },
    });
    return {
      code,
      fromVersion,
      toVersion,
      addedRequirements: [...toReq].filter((item) => !fromReq.has(item)),
      removedRequirements: [...fromReq].filter((item) => !toReq.has(item)),
      mappings: mappings.map((item) => ({
        id: item.id,
        commonControl: item.commonControl.code,
        target: item.targetControl.code,
        status: item.status,
        strength: item.strength,
        standardId: item.targetStandardId,
      })),
    };
  }

  async previewImport(user: AuthUser, body: { fixtureCode?: string; fixtureVersion?: string; payload?: FrameworkFixture }) {
    const payload = body.payload ?? fixtureByCode(body.fixtureCode ?? '', body.fixtureVersion);
    if (!payload) throw new BadRequestException('A framework fixture or payload is required');
    this.assertPayload(payload);
    const digest = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const existing = await this.prisma.frameworkImport.findUnique({
      where: {
        organizationId_code_version_digest: {
          organizationId: user.organizationId,
          code: payload.code,
          version: payload.version,
          digest,
        },
      },
    });
    if (existing) return existing;
    return this.prisma.frameworkImport.create({
      data: {
        organizationId: user.organizationId,
        code: payload.code,
        version: payload.version,
        name: payload.name,
        provenance: payload.provenance,
        edition: payload.edition,
        effectiveDate: payload.effectiveDate ? new Date(payload.effectiveDate) : null,
        payload: payload as unknown as Prisma.InputJsonValue,
        digest,
        createdById: user.id,
      },
    });
  }

  async listImports(organizationId: string, query: { page?: string; pageSize?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.frameworkImport.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
      this.prisma.frameworkImport.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async validateImport(user: AuthUser, id: string) {
    const record = await this.requireImport(user.organizationId, id);
    this.assertPayload(record.payload as FrameworkFixture);
    return this.prisma.frameworkImport.update({ where: { id }, data: { status: 'VALIDATED' } });
  }

  async approveImport(user: AuthUser, id: string) {
    const record = await this.requireImport(user.organizationId, id);
    if (record.status !== 'VALIDATED' && record.status !== 'PREVIEW') {
      throw new ConflictException('Import is not ready for approval');
    }
    return this.prisma.frameworkImport.update({ where: { id }, data: { status: 'APPROVED' } });
  }

  async activateImport(user: AuthUser, id: string) {
    const record = await this.requireImport(user.organizationId, id);
    if (record.status !== 'APPROVED') throw new ConflictException('Import must be approved before activation');
    const payload = record.payload as FrameworkFixture;
    const standard = await this.prisma.standard.upsert({
      where: { organizationId_code_version: { organizationId: user.organizationId, code: payload.code, version: payload.version } },
      update: { name: payload.name, description: payload.provenance, status: 'ACTIVE' },
      create: {
        organizationId: user.organizationId,
        code: payload.code,
        version: payload.version,
        name: payload.name,
        description: payload.provenance,
      },
    });
    const requirementIds: Record<string, string> = {};
    for (const requirement of payload.requirements) {
      const row = await this.prisma.requirement.upsert({
        where: { standardId_code: { standardId: standard.id, code: requirement.code } },
        update: { title: requirement.title, description: requirement.description },
        create: {
          organizationId: user.organizationId,
          standardId: standard.id,
          code: requirement.code,
          title: requirement.title,
          description: requirement.description,
        },
      });
      requirementIds[requirement.code] = row.id;
    }
    for (const control of payload.controls) {
      const row = await this.prisma.control.upsert({
        where: { standardId_code: { standardId: standard.id, code: control.code } },
        update: { title: control.title, description: control.description, status: 'ACTIVE' },
        create: {
          organizationId: user.organizationId,
          standardId: standard.id,
          code: control.code,
          title: control.title,
          description: control.description,
        },
      });
      if (requirementIds[control.requirement]) {
        await this.prisma.controlRequirement.upsert({
          where: { controlId_requirementId: { controlId: row.id, requirementId: requirementIds[control.requirement] } },
          update: {},
          create: { controlId: row.id, requirementId: requirementIds[control.requirement] },
        });
      }
    }
    return this.prisma.frameworkImport.update({
      where: { id },
      data: { status: 'ACTIVE', standardId: standard.id },
    });
  }

  async retireImport(user: AuthUser, id: string) {
    const record = await this.requireImport(user.organizationId, id);
    if (record.standardId) {
      await this.prisma.standard.update({ where: { id: record.standardId }, data: { status: 'RETIRED' } });
    }
    return this.prisma.frameworkImport.update({ where: { id }, data: { status: 'RETIRED' } });
  }

  async diffImport(organizationId: string, id: string) {
    const record = await this.requireImport(organizationId, id);
    const payload = record.payload as FrameworkFixture;
    const current = await this.prisma.standard.findFirst({
      where: { organizationId, code: payload.code, version: payload.version },
      include: { requirements: true },
    });
    const incoming = new Set(payload.requirements.map((item) => item.code));
    const existing = new Set(current?.requirements.map((item) => item.code) ?? []);
    return {
      digest: record.digest,
      fallbackDigest: digestPayload(payload),
      added: [...incoming].filter((item) => !existing.has(item)),
      removed: [...existing].filter((item) => !incoming.has(item)),
      unchanged: [...incoming].filter((item) => existing.has(item)),
    };
  }

  private async requireMapping(organizationId: string, id: string) {
    const mapping = await this.prisma.frameworkMapping.findFirst({ where: { id, organizationId } });
    if (!mapping) throw new NotFoundException('Mapping not found');
    return mapping;
  }

  private async requireImport(organizationId: string, id: string) {
    const record = await this.prisma.frameworkImport.findFirst({ where: { id, organizationId } });
    if (!record) throw new NotFoundException('Framework import not found');
    return record;
  }

  private assertPayload(payload: FrameworkFixture) {
    if (!payload?.code || !payload.version || !payload.name || !payload.provenance) {
      throw new BadRequestException('Framework import requires code, version, name and provenance');
    }
    if (!Array.isArray(payload.requirements) || payload.requirements.length === 0) {
      throw new BadRequestException('Framework import requires at least one requirement');
    }
    if (!payload.provenance.toLowerCase().includes('synthetic') && !payload.provenance.toLowerCase().includes('authorized')) {
      throw new BadRequestException('Framework provenance must identify authorized or synthetic source material');
    }
  }
}
