import { AuthUser } from '../auth/auth.types';
import { filtersFor } from '../access/filters';
import { BadRequestException, Injectable } from '@nestjs/common';
import { endOfLocalDay, localIsoDate, startOfLocalDay } from '../common/dates';
import { PrismaService } from '../common/prisma.service';
import { computeCompliance, isApprovedAndCurrent } from '../domain/compliance';
import { translateFormula, type Locale } from '../common/locale';
import { EvidenceService } from '../evidence/evidence.service';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly evidence: EvidenceService,
  ) {}

  async dashboard(organizationId: string, range?: { from?: string; to?: string }, locale: Locale = 'en', user?: AuthUser) {
    const filters = user ? await filtersFor(this.prisma, user) : undefined;
    await this.evidence.expireOverdue(organizationId);
    const controls = await this.prisma.control.findMany({
      where: { organizationId },
      include: { evidence: { where: { evidence: filters?.evidence ?? { organizationId, deletedAt: null } }, include: { evidence: true } }, standard: true },
    });
    const now = new Date();
    const snapshot = computeCompliance(
      controls.map((control) => ({
        controlId: control.id,
        status: control.status,
        evidence: control.evidence.map((item) => ({
          status: item.evidence.status,
          validUntil: item.evidence.validUntil,
          validFrom: item.evidence.validFrom,
        })),
      })), now,
    );

    const pendingReviews = await this.prisma.evidence.count({
      where: { ...filters?.evidence, organizationId, status: 'UNDER_REVIEW', deletedAt: null },
    });
    const openFindings = await this.prisma.finding.count({
      where: { ...filters?.finding, organizationId, status: { in: ['OPEN', 'IN_REMEDIATION', 'PENDING_VALIDATION'] } },
    });

    const missingControls = controls
      .filter((control) => control.status === 'ACTIVE')
      .filter(
        (control) =>
          !control.evidence.some(
            (item) =>
              isApprovedAndCurrent(item.evidence.status, item.evidence.validUntil, now, item.evidence.validFrom),
          ),
      )
      .map((control) => ({
        id: control.id,
        code: control.code,
        title: control.title,
        standard: control.standard.code,
      }));

    const expiredEvidence = await this.prisma.evidence.findMany({
      where: { ...filters?.evidence, organizationId, status: 'EXPIRED', deletedAt: null },
      select: { id: true, title: true, validUntil: true },
    });

    const analytics = await this.analytics(organizationId, controls, now, range, filters, user);

    return {
      ...snapshot,
      formula: translateFormula(locale),
      pendingReviews,
      openFindings,
      missingControls,
      expiredEvidence,
      readinessPercent: snapshot.readiness === null ? null : Math.round(snapshot.readiness * 1000) / 10,
      ...analytics,
    };
  }

  private async analytics(
    organizationId: string,
    controls: Array<{
      status: string;
      standard: { code: string; name: string };
      evidence: Array<{ evidence: { status: string; validUntil: Date | null; validFrom: Date | null } }>;
    }>,
    now: Date,
    range?: { from?: string; to?: string },
    filters?: Awaited<ReturnType<typeof filtersFor>>, user?: AuthUser,
  ) {
    const to = range?.to ? endOfLocalDay(range.to) : now;
    const from = range?.from ? startOfLocalDay(range.from) : startOfLocalDay(localIsoDate(to));
    if (!range?.from) from.setDate(from.getDate() - 13);
    if (from > to) throw new BadRequestException('Invalid activity date range');
    const [evidenceRows, findingRows, findingStatusRows, auditRows, documentRows, remediationRows, logs, expiringSoon] = await Promise.all([
      this.prisma.evidence.groupBy({
        by: ['status'],
        where: { ...filters?.evidence, organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.finding.groupBy({
        by: ['severity'],
        where: { ...filters?.finding, organizationId },
        _count: { _all: true },
      }),
      this.prisma.finding.groupBy({
        by: ['status'],
        where: { ...filters?.finding, organizationId },
        _count: { _all: true },
      }),
      this.prisma.audit.groupBy({
        by: ['status'],
        where: { ...filters?.audit, organizationId },
        _count: { _all: true },
      }),
      this.prisma.document.groupBy({
        by: ['status'],
        where: { ...filters?.document, organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.remediation.groupBy({
        by: ['status'],
        where: { finding: filters?.finding ?? { organizationId } },
        _count: { _all: true },
      }),
      this.prisma.auditLog.findMany({
        where: {
          organizationId, actorId: user && !user.permissions.includes("admin.manage") ? user.id : undefined,
          createdAt: { gte: from, lte: to },
        },
        select: { createdAt: true },
      }),
      this.prisma.evidence.findMany({
        where: {
          ...filters?.evidence, organizationId,
          deletedAt: null,
          status: 'APPROVED',
          validUntil: {
            gte: new Date(),
            lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        },
        select: { id: true, title: true, validUntil: true },
        orderBy: { validUntil: 'asc' },
      }),
    ]);

    const coverageByStandard = Object.values(
      controls.reduce<Record<string, { code: string; name: string; applicable: number; covered: number }>>(
        (acc, control) => {
          const key = control.standard.code;
          acc[key] ??= { code: control.standard.code, name: control.standard.name, applicable: 0, covered: 0 };
          if (control.status !== 'ACTIVE') return acc;
          acc[key].applicable += 1;
          const covered = control.evidence.some(
            (item) =>
              isApprovedAndCurrent(item.evidence.status, item.evidence.validUntil, now, item.evidence.validFrom),
          );
          if (covered) acc[key].covered += 1;
          return acc;
        },
        {},
      ),
    );

    const startDay = new Date(from);
    startDay.setHours(0, 0, 0, 0);
    const endDay = new Date(to);
    endDay.setHours(0, 0, 0, 0);
    const counts = new Map<string, number>();
    for (const log of logs) {
      const key = localIsoDate(log.createdAt);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const activityByDay = [];
    for (const day = new Date(startDay); day <= endDay; day.setDate(day.getDate() + 1)) {
      const date = localIsoDate(day);
      activityByDay.push({ date, count: counts.get(date) ?? 0 });
    }

    const tally = (rows: Array<{ status?: string; severity?: string; _count: { _all: number } }>, key: 'status' | 'severity') =>
      rows.map((row) => ({ key: String(row[key]), count: row._count._all }));

    return {
      evidenceByStatus: tally(evidenceRows, 'status'),
      findingsBySeverity: tally(findingRows, 'severity'),
      findingsByStatus: tally(findingStatusRows, 'status'),
      auditsByStatus: tally(auditRows, 'status'),
      documentsByStatus: tally(documentRows, 'status'),
      remediationsByStatus: tally(remediationRows, 'status'),
      coverageByStandard,
      activityByDay,
      expiringSoon,
    };
  }
}
