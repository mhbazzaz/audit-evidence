import { ForbiddenException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { AuditLogService } from '../audit-log/audit-log.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../auth/auth.types';
import { acceptanceExpired, scoreLikelihoodImpact } from '../domain/risk';

@Injectable()
export class RisksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly notifications: NotificationsService,
  ) {}

  async ensureMatrix(organizationId: string) {
    return this.prisma.scoringMatrix.upsert({
      where: { organizationId_name_revision: { organizationId, name: 'Default 5x5', revision: 1 } },
      update: { active: true },
      create: { organizationId, name: 'Default 5x5', revision: 1 },
    });
  }

  async list(organizationId: string, query: { page?: string; pageSize?: string; q?: string }) {
    await this.ensureMatrix(organizationId);
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      ...(query.q ? { OR: [{ title: { contains: query.q, mode: 'insensitive' as const } }, { code: { contains: query.q, mode: 'insensitive' as const } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.risk.findMany({
        where,
        include: { assessments: { orderBy: { createdAt: 'desc' }, take: 4 }, treatments: true, acceptances: { orderBy: { createdAt: 'desc' }, take: 1 } },
        orderBy: { code: 'asc' },
        skip,
        take,
      }),
      this.prisma.risk.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async get(organizationId: string, id: string) {
    const risk = await this.prisma.risk.findFirst({
      where: { id, organizationId },
      include: { assessments: { include: { matrix: true }, orderBy: { createdAt: 'desc' } }, treatments: true, acceptances: { orderBy: { createdAt: 'desc' } } },
    });
    if (!risk) throw new NotFoundException('Risk not found');
    return risk;
  }

  async create(user: AuthUser, body: { code: string; title: string; description?: string; unitId?: string; assetId?: string; controlId?: string }) {
    if (!body.code?.trim() || !body.title?.trim()) throw new BadRequestException('Risk code and title are required');
    const risk = await this.prisma.risk.create({
      data: {
        organizationId: user.organizationId,
        code: body.code.trim(),
        title: body.title.trim(),
        description: body.description ?? null,
        ownerId: user.id,
        unitId: body.unitId ?? user.primaryUnitId ?? null,
        assetId: body.assetId ?? null,
        controlId: body.controlId ?? null,
      },
    });
    await this.auditLog.record({ organizationId: user.organizationId, actorId: user.id, action: 'risk.create', resource: 'risk', resourceId: risk.id, after: risk });
    return risk;
  }

  async assess(user: AuthUser, id: string, body: { kind: 'INHERENT' | 'RESIDUAL'; likelihood: number; impact: number; justification: string }) {
    if (!body.justification?.trim()) throw new BadRequestException('Assessment justification is required');
    if (body.kind !== 'INHERENT' && body.kind !== 'RESIDUAL') throw new BadRequestException('Assessment kind is invalid');
    await this.get(user.organizationId, id);
    let score: number;
    try {
      score = scoreLikelihoodImpact(body.likelihood, body.impact);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid score');
    }
    const matrix = await this.ensureMatrix(user.organizationId);
    return this.prisma.riskAssessment.create({
      data: {
        organizationId: user.organizationId,
        riskId: id,
        matrixId: matrix.id,
        kind: body.kind,
        likelihood: body.likelihood,
        impact: body.impact,
        score,
        justification: body.justification.trim(),
        actorId: user.id,
      },
    });
  }

  async treat(user: AuthUser, id: string, body: { strategy: string; plan: string; cost?: number; dueDate?: string }) {
    if (!['MITIGATE', 'ACCEPT', 'TRANSFER', 'AVOID'].includes(body.strategy)) throw new BadRequestException('Treatment strategy is invalid');
    if (!body.plan?.trim()) throw new BadRequestException('Treatment plan is required');
    await this.get(user.organizationId, id);
    return this.prisma.riskTreatment.create({
      data: { riskId: id, strategy: body.strategy, plan: body.plan.trim(), ownerId: user.id, cost: body.cost ?? null, dueDate: body.dueDate ? new Date(body.dueDate) : null },
    });
  }

  async accept(user: AuthUser, id: string, body: { rationale: string; expiresAt: string; appetite?: number; compensating?: string }) {
    if (!body.rationale?.trim()) throw new BadRequestException('Acceptance rationale is required');
    const risk = await this.get(user.organizationId, id);
    const residual = risk.assessments.find((item) => item.kind === 'RESIDUAL');
    if (!residual) throw new BadRequestException('A residual assessment is required before acceptance');
    const appetite = Number(process.env.RISK_APPETITE ?? 9);
    if (!Number.isInteger(appetite) || appetite < 1 || appetite > 25) throw new BadRequestException('Invalid risk appetite policy');
    if (residual.score > appetite && !user.permissions.includes('admin.manage')) {
      throw new ForbiddenException('Above-appetite acceptance requires elevated approval');
    }
    if (residual.score > appetite && !body.compensating?.trim()) {
      throw new BadRequestException('Above-appetite acceptance requires compensating measures');
    }
    const expiresAt = new Date(body.expiresAt);
    if (!(expiresAt.getTime() > Date.now())) throw new BadRequestException('Acceptance must be time-limited');
    const record = await this.prisma.riskAcceptance.create({
      data: {
        organizationId: user.organizationId,
        riskId: id,
        residualScore: residual.score,
        appetite,
        rationale: body.rationale.trim(),
        compensating: body.compensating ?? null,
        acceptedById: user.id,
        expiresAt,
      },
    });
    await this.prisma.risk.update({ where: { id }, data: { status: residual.score > appetite ? 'ACCEPTED_ABOVE_APPETITE' : 'ACCEPTED', reviewDueAt: expiresAt } });
    return record;
  }

  async heatmap(organizationId: string, cell?: string) {
    const risks = await this.prisma.risk.findMany({
      where: { organizationId },
      include: { assessments: { orderBy: { createdAt: 'desc' } } },
    });
    const cells: Record<string, number> = {};
    const drilldown: Array<{ id: string; code: string; title: string; likelihood: number; impact: number; score: number }> = [];
    for (const risk of risks) {
      const residual = risk.assessments.find((item) => item.kind === 'RESIDUAL') ?? risk.assessments.find((item) => item.kind === 'INHERENT');
      if (!residual) continue;
      const key = `${residual.likelihood}x${residual.impact}`;
      cells[key] = (cells[key] ?? 0) + 1;
      if (cell && key === cell) {
        drilldown.push({ id: risk.id, code: risk.code, title: risk.title, likelihood: residual.likelihood, impact: residual.impact, score: residual.score });
      }
    }
    return { cells, total: risks.length, cell: cell ?? null, drilldown };
  }

  kris(organizationId: string) {
    return this.prisma.kriDefinition.findMany({
      where: { organizationId },
      include: { observations: { orderBy: { observedAt: 'desc' }, take: 12 } },
      orderBy: { code: 'asc' },
    });
  }

  async createKri(user: AuthUser, body: { code: string; name: string; unit: string; threshold: number }) {
    if (!body.code?.trim() || !body.name?.trim()) throw new BadRequestException('KRI code and name are required');
    return this.prisma.kriDefinition.create({
      data: {
        organizationId: user.organizationId,
        code: body.code.trim(),
        name: body.name.trim(),
        unit: body.unit?.trim() || 'count',
        threshold: body.threshold,
      },
    });
  }

  async observeKri(user: AuthUser, id: string, body: { value: number; observedAt?: string }) {
    const kri = await this.prisma.kriDefinition.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!kri) throw new NotFoundException('KRI not found');
    return this.prisma.kriObservation.create({
      data: { kriId: id, value: body.value, observedAt: body.observedAt ? new Date(body.observedAt) : new Date() },
    });
  }

  async tick(organizationId: string) {
    const expired = await this.prisma.riskAcceptance.findMany({
      where: { organizationId, expiresAt: { lte: new Date() }, escalatedAt: null },
      include: { risk: true },
    });
    for (const item of expired) {
      if (!acceptanceExpired(item.expiresAt)) continue;
      await this.prisma.riskAcceptance.update({ where: { id: item.id }, data: { escalatedAt: new Date() } });
      const changed = await this.prisma.risk.updateMany({
        where: { id: item.riskId, organizationId, reviewDueAt: item.expiresAt, status: { in: ['ACCEPTED', 'ACCEPTED_ABOVE_APPETITE'] } },
        data: { status: 'REVIEW_DUE' },
      });
      if (!changed.count) continue;
      await this.prisma.auditUniverseItem.upsert({
        where: { organizationId_code: { organizationId, code: `RISK-${item.risk.code}` } },
        update: { inherentScore: item.residualScore, name: item.risk.title, riskId: item.riskId },
        create: {
          organizationId,
          kind: 'RISK',
          code: `RISK-${item.risk.code}`,
          name: item.risk.title,
          inherentScore: item.residualScore,
          riskId: item.riskId,
        },
      });
      await this.notifications.notify({
        organizationId,
        userId: item.risk.ownerId,
        title: 'Risk acceptance expired',
        body: `${item.risk.code} requires review.`,
        href: `/risks/${item.riskId}`,
      });
    }
    return { escalated: expired.length };
  }
}
