import { filtersFor } from '../access/filters';
import { ConflictException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { sampleIds } from '../domain/workflow-graph';

@Injectable()
export class PlanningService {
  constructor(private readonly prisma: PrismaService) {}

  universe(organizationId: string) {
    return this.prisma.auditUniverseItem.findMany({ where: { organizationId }, orderBy: { code: 'asc' } });
  }

  createUniverse(user: AuthUser, body: { kind: string; code: string; name: string; inherentScore?: number; unitId?: string; assetId?: string }) {
    if (!body.code?.trim() || !body.name?.trim()) throw new BadRequestException('Universe code and name are required');
    return this.prisma.auditUniverseItem.create({
      data: {
        organizationId: user.organizationId,
        kind: body.kind || 'PROCESS',
        code: body.code.trim(),
        name: body.name.trim(),
        inherentScore: body.inherentScore ?? 0,
        unitId: body.unitId ?? null,
        assetId: body.assetId ?? null,
      },
    });
  }

  async createPlan(user: AuthUser, body: { year: number; capacityHours: number }) {
    if (!Number.isSafeInteger(body.year) || !Number.isSafeInteger(body.capacityHours)) throw new BadRequestException('Plan year and capacity are required');
    return this.prisma.annualPlan.create({
      data: { organizationId: user.organizationId, year: body.year, capacityHours: body.capacityHours },
    });
  }

  async addEngagement(user: AuthUser, planId: string, body: { name: string; hours: number; ownerId: string; startsOn: string; endsOn: string; universeItemId?: string }) {
    const plan = await this.prisma.annualPlan.findFirst({ where: { id: planId, organizationId: user.organizationId }, include: { engagements: true } });
    if (!plan) throw new NotFoundException('Annual plan not found');
    await this.prisma.planEngagement.create({
      data: {
        planId,
        name: body.name,
        hours: body.hours,
        ownerId: body.ownerId,
        startsOn: new Date(body.startsOn),
        endsOn: new Date(body.endsOn),
        universeItemId: body.universeItemId ?? null,
      },
    });
    return this.plan(user.organizationId, planId);
  }

  async plan(organizationId: string, id: string) {
    const plan = await this.prisma.annualPlan.findFirst({ where: { id, organizationId }, include: { engagements: true } });
    if (!plan) throw new NotFoundException('Annual plan not found');
    const hoursByOwner: Record<string, number> = {};
    for (const item of plan.engagements) hoursByOwner[item.ownerId] = (hoursByOwner[item.ownerId] ?? 0) + item.hours;
    const overbooked = Object.entries(hoursByOwner)
      .filter(([, hours]) => hours > plan.capacityHours)
      .map(([ownerId, hours]) => ({ ownerId, hours, capacityHours: plan.capacityHours }));
    return { ...plan, overbooked, allocatedHours: plan.engagements.reduce((sum, item) => sum + item.hours, 0) };
  }

  listPlans(organizationId: string) {
    return this.prisma.annualPlan.findMany({ where: { organizationId }, include: { engagements: true }, orderBy: { year: 'desc' } });
  }

  async sample(user: AuthUser, body: { population: string[]; sampleSize: number; seed: string; method?: string; auditId?: string }) {
    if (!body.population?.length || !body.seed) throw new BadRequestException('Population and seed are required');
    const selected = sampleIds(body.population, body.sampleSize, body.seed);
    return this.prisma.samplePlan.create({
      data: {
        organizationId: user.organizationId,
        auditId: body.auditId ?? null,
        method: body.method ?? 'SEEDED_RANDOM',
        seed: body.seed,
        population: body.population as unknown as Prisma.InputJsonValue,
        sampleSize: body.sampleSize,
        selected: selected as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async startInterval(user: AuthUser, body: { stage: string; eligibleIds: string[]; auditId?: string; startedAt?: string }) {
    if (!body.eligibleIds?.length) throw new BadRequestException('Eligible reviewers are required');
    return this.prisma.workInterval.create({
      data: {
        organizationId: user.organizationId,
        auditId: body.auditId ?? null,
        stage: body.stage,
        eligibleIds: body.eligibleIds as unknown as Prisma.InputJsonValue,
        startedAt: body.startedAt ? new Date(body.startedAt) : new Date(),
      },
    });
  }

  async completeInterval(user: AuthUser, id: string, endedAt?: string) {
    const interval = await this.prisma.workInterval.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!interval) throw new NotFoundException('Work interval not found');
    if (interval.completion) throw new ConflictException('Interval already completed');
    const eligible = Array.isArray(interval.eligibleIds) ? (interval.eligibleIds as string[]) : [];
    if (eligible.length && !eligible.includes(user.id)) throw new BadRequestException('Only an eligible reviewer can complete this interval');
    const end = endedAt ? new Date(endedAt) : new Date();
    if (!Number.isFinite(end.getTime()) || end < interval.startedAt || end > new Date()) throw new BadRequestException('Invalid completion date');
    const elapsedMinutes = Math.max(0, Math.round((end.getTime() - interval.startedAt.getTime()) / 60000));
    const result = await this.prisma.workInterval.updateMany({
      where: { id, completion: false },
      data: { actingUserId: user.id, endedAt: end, elapsedMinutes, completion: true },
    });
    if (!result.count) throw new ConflictException('Interval already completed');
    return this.prisma.workInterval.findUniqueOrThrow({ where: { id } });
  }

  async reopenInterval(user: AuthUser, id: string) {
    const interval = await this.prisma.workInterval.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!interval) throw new NotFoundException('Work interval not found');
    if (!interval.completion) throw new BadRequestException('Only a completed interval can be reopened');
    return this.prisma.workInterval.create({
      data: {
        organizationId: user.organizationId,
        auditId: interval.auditId,
        stage: interval.stage,
        eligibleIds: interval.eligibleIds as object,
        startedAt: new Date(),
      },
    });
  }

  async workload(user: AuthUser) {
    const { organizationId } = user;
    const filters = await filtersFor(this.prisma, user);
    const audits = await this.prisma.audit.findMany({ where: filters.audit, select: { id: true } });
    const rows = await this.prisma.workInterval.groupBy({
      by: ['actingUserId', 'stage', 'completion'],
      where: { organizationId, OR: [{ auditId: null }, { auditId: { in: audits.map(row => row.id) } }] },
      _sum: { elapsedMinutes: true }, _count: { _all: true },
      orderBy: [{ actingUserId: 'asc' }, { stage: 'asc' }],
    });
    const users = await this.prisma.user.findMany({ where: { organizationId }, select: { id: true, displayName: true } });
    const names = new Map(users.map(item => [item.id, item.displayName]));
    return rows.map(row => ({
      id: [row.actingUserId, row.stage, row.completion].join('/'), stage: row.stage, completion: row.completion,
      actingUserId: row.actingUserId, name: row.actingUserId && names.get(row.actingUserId),
      elapsedMinutes: row._sum.elapsedMinutes ?? 0, count: row._count._all,
    }));
  }

  async closeFinding(user: AuthUser, findingId: string, body: { evidenceId: string; reason?: string }) {
    if (!body.evidenceId) throw new BadRequestException('Closing a finding needs validation evidence');
    const filters = await filtersFor(this.prisma, user);
    const finding = await this.prisma.finding.findFirst({ where: { id: findingId, ...filters.finding } });
    if (!finding) throw new NotFoundException('Finding not found');
    if (finding.ownerId === user.id) throw new BadRequestException('Finding closure needs an independent reviewer');
    const evidence = await this.prisma.evidence.findFirst({
      where: { id: body.evidenceId, ...filters.evidence, status: 'APPROVED' },
    });
    if (!evidence || (evidence.validUntil && evidence.validUntil < new Date()) || (evidence.validFrom && evidence.validFrom > new Date())) throw new BadRequestException('Validation evidence must be approved');
    return this.prisma.finding.update({
      where: { id: findingId },
      data: { status: 'CLOSED', evidenceId: evidence.id },
    });
  }
}
