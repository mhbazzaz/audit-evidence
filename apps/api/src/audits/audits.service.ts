import { filtersFor } from '../access/filters';
import { requireReferences } from '../common/references';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditStatus, FindingSeverity, FindingStatus, RemediationStatus, RequestStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { endOfLocalDay, startOfLocalDay } from '../common/dates';
import { parseBusinessDate } from '../domain/calendar';
import { AuditLogService } from '../audit-log/audit-log.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../auth/auth.types';
import { ScopeService } from '../access/scope.service';

@Injectable()
export class AuditsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly notifications: NotificationsService,
    private readonly scope?: ScopeService,
  ) {}

  async list(
    organizationId: string,
    query: { page?: string; pageSize?: string; q?: string; from?: string; to?: string; status?: string },
    user?: AuthUser,
  ) {
    const { page, pageSize, skip, take } = parsePage(query);
    const filters = user && this.scope ? await filtersFor(this.prisma, user) : undefined;
    const scoped = filters?.audit ?? { organizationId };
    const where = {
      ...scoped,
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' as const } } : {}),
      ...(query.status ? { status: query.status as AuditStatus } : {}),
      ...(query.from ? { startsOn: { gte: startOfLocalDay(query.from) } } : {}),
      ...(query.to ? { endsOn: { lte: endOfLocalDay(query.to) } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.audit.findMany({
        where,
        include: { owner: true, _count: { select: { requests: { where: filters?.request }, findings: { where: filters?.finding }, controls: true } } },
        orderBy: { startsOn: 'desc' },
        skip,
        take,
      }),
      this.prisma.audit.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async get(organizationId: string, id: string, user?: AuthUser) {
    const filters = user && this.scope ? await filtersFor(this.prisma, user) : undefined;
    const scoped = filters?.audit ?? { organizationId };
    const audit = await this.prisma.audit.findFirst({
      where: { id, ...scoped },
      include: {
        owner: true,
        standards: { include: { standard: true } },
        controls: { include: { control: true } },
        requests: { where: filters?.request, include: { control: true, owner: true, comments: filters?.manager ? true : { where: { visibility: { not: "INTERNAL" } } } } },
        findings: { where: filters?.finding, include: { owner: true, remediations: { include: { owner: true, evidence: { where: { evidence: filters?.evidence } } } } } },
      },
    });
    if (!audit) throw new NotFoundException('Audit not found');
    return audit;
  }

  async create(
    user: AuthUser,
    body: {
      name: string;
      scope: string;
      startsOn: string;
      endsOn: string;
      standardIds?: string[];
      controlIds?: string[];
    },
    ip?: string,
  ) {
    await requireReferences(body.standardIds ?? [], ids =>
      this.prisma.standard.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    await requireReferences(body.controlIds ?? [], ids =>
      this.prisma.control.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    const unitId = this.scope ? await this.scope.defaultUnitId(user) : user.primaryUnitId ?? null;
    const audit = await this.prisma.audit.create({
      data: {
        organizationId: user.organizationId,
        name: body.name,
        scope: body.scope,
        ownerId: user.id,
        unitId,
        startsOn: startOfLocalDay(parseBusinessDate(body.startsOn.slice(0, 10))),
        endsOn: startOfLocalDay(parseBusinessDate(body.endsOn.slice(0, 10))),
        standards: body.standardIds?.length
          ? { create: body.standardIds.map((standardId) => ({ standardId })) }
          : undefined,
        controls: body.controlIds?.length
          ? { create: body.controlIds.map((controlId) => ({ controlId })) }
          : undefined,
      },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'audit.create',
      resource: 'audit',
      resourceId: audit.id,
      ip,
      after: audit,
    });
    return this.get(user.organizationId, audit.id, user);
  }

  async updateStatus(user: AuthUser, id: string, status: AuditStatus) {
    await this.get(user.organizationId, id, user);
    await this.prisma.audit.update({ where: { id }, data: { status } });
    return this.get(user.organizationId, id, user);
  }

  async createRequest(
    user: AuthUser,
    auditId: string,
    body: { controlId: string; evidenceNeeded: string; ownerId: string; dueDate: string },
  ) {
    await this.get(user.organizationId, auditId, user);
    await requireReferences([body.ownerId], ids =>
      this.prisma.user.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    await requireReferences([body.controlId], ids =>
      this.prisma.control.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    const request = await this.prisma.auditRequest.create({
      data: {
        organizationId: user.organizationId,
        auditId,
        controlId: body.controlId,
        evidenceNeeded: body.evidenceNeeded,
        ownerId: body.ownerId,
        dueDate: startOfLocalDay(parseBusinessDate(body.dueDate.slice(0, 10))),
        originalDueDate: startOfLocalDay(parseBusinessDate(body.dueDate.slice(0, 10))),
      },
    });
    await this.notifications.notify({
      organizationId: user.organizationId,
      userId: body.ownerId,
      title: 'Audit evidence requested',
      body: body.evidenceNeeded,
      href: `/audits/${auditId}`,
    });
    return request;
  }

  async commentRequest(user: AuthUser, requestId: string, body: string) {
    const request = await this.prisma.auditRequest.findFirst({
      where: { id: requestId, ...(await filtersFor(this.prisma, user)).request },
    });
    if (!request) throw new NotFoundException('Audit request not found');
    return this.prisma.auditRequestComment.create({
      data: { requestId, authorId: user.id, body },
    });
  }

  async updateRequest(user: AuthUser, requestId: string, status: RequestStatus) {
    const request = await this.prisma.auditRequest.findFirst({
      where: { id: requestId, ...(await filtersFor(this.prisma, user)).request },
    });
    if (!request) throw new NotFoundException('Audit request not found');
    return this.prisma.auditRequest.update({ where: { id: requestId }, data: { status } });
  }

  async createFinding(
    user: AuthUser,
    auditId: string,
    body: {
      severity: FindingSeverity;
      description: string;
      recommendation: string;
      ownerId: string;
      dueDate: string;
      controlId?: string;
      evidenceId?: string;
    },
  ) {
    const audit = await this.get(user.organizationId, auditId, user);
    await requireReferences([body.ownerId], ids =>
      this.prisma.user.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    await requireReferences(body.controlId == null ? [] : [body.controlId], ids =>
      this.prisma.control.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    const evidenceFilter = (await filtersFor(this.prisma, user)).evidence;
    await requireReferences(body.evidenceId == null ? [] : [body.evidenceId], ids =>
      this.prisma.evidence.count({ where: { id: { in: ids }, ...evidenceFilter } }),
    );
    return this.prisma.finding.create({
      data: {
        organizationId: user.organizationId,
        auditId,
        unitId: audit.unitId,
        severity: body.severity,
        description: body.description,
        recommendation: body.recommendation,
        ownerId: body.ownerId,
        dueDate: startOfLocalDay(parseBusinessDate(body.dueDate.slice(0, 10))),
        controlId: body.controlId,
        evidenceId: body.evidenceId,
      },
    });
  }

  async listFindings(
    organizationId: string,
    query: { page?: string; pageSize?: string; status?: string; from?: string; to?: string },
    user?: AuthUser,
  ) {
    const { page, pageSize, skip, take } = parsePage(query);
    const filters = user && this.scope ? await filtersFor(this.prisma, user) : undefined;
    const scoped = filters?.finding ?? { organizationId };
    const where = {
      ...scoped,
      ...(query.status ? { status: query.status as FindingStatus } : {}),
      ...(query.from || query.to
        ? {
            dueDate: {
              ...(query.from ? { gte: startOfLocalDay(query.from) } : {}),
              ...(query.to ? { lte: endOfLocalDay(query.to) } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.finding.findMany({
        where,
        include: { audit: true, owner: true, control: true, remediations: true },
        orderBy: { dueDate: 'asc' },
        skip,
        take,
      }),
      this.prisma.finding.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async getFinding(organizationId: string, id: string, user?: AuthUser) {
    const filters = user && this.scope ? await filtersFor(this.prisma, user) : undefined;
    const scoped = filters?.finding ?? { organizationId };
    const finding = await this.prisma.finding.findFirst({
      where: { id, ...scoped },
      include: {
        audit: true,
        owner: true,
        control: true,
        evidence: true,
        remediations: { include: { owner: true, evidence: { where: { evidence: filters?.evidence }, include: { evidence: true } } } },
      },
    });
    if (!finding) throw new NotFoundException('Finding not found');
    return finding;
  }

  async createRemediation(
    user: AuthUser,
    findingId: string,
    body: { action: string; ownerId: string; dueDate: string },
  ) {
    await this.getFinding(user.organizationId, findingId, user);
    await requireReferences([body.ownerId], ids =>
      this.prisma.user.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    const remediation = await this.prisma.remediation.create({
      data: {
        findingId,
        action: body.action,
        ownerId: body.ownerId,
        dueDate: startOfLocalDay(parseBusinessDate(body.dueDate.slice(0, 10))),
      },
    });
    await this.prisma.finding.update({
      where: { id: findingId },
      data: { status: 'IN_REMEDIATION' },
    });
    return remediation;
  }

  async updateRemediation(
    user: AuthUser,
    id: string,
    body: { status?: RemediationStatus; evidenceId?: string },
  ) {
    const remediation = await this.prisma.remediation.findFirst({
      where: { id, finding: (await filtersFor(this.prisma, user)).finding },
    });
    if (!remediation) throw new NotFoundException('Remediation not found');
    if (body.evidenceId) {
      const evidenceFilter = (await filtersFor(this.prisma, user)).evidence;
      await requireReferences([body.evidenceId], ids =>
        this.prisma.evidence.count({ where: { id: { in: ids }, ...evidenceFilter } }),
      );

      await this.prisma.remediationEvidence.upsert({
        where: { remediationId_evidenceId: { remediationId: id, evidenceId: body.evidenceId } },
        update: {},
        create: { remediationId: id, evidenceId: body.evidenceId },
      });
    }
    return this.prisma.remediation.update({
      where: { id },
      data: {
        status: body.status,
        completedAt: body.status === 'COMPLETED' ? new Date() : undefined,
      },
    });
  }
}
