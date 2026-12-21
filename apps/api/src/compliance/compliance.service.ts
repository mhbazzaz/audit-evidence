import { Injectable } from '@nestjs/common';
import { endOfLocalDay, localIsoDate, startOfLocalDay } from '../common/dates';
import { PrismaService } from '../common/prisma.service';
import { computeCompliance } from '../domain/compliance';
import { translateFormula, type Locale } from '../common/locale';
import { EvidenceService } from '../evidence/evidence.service';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly evidence: EvidenceService,
  ) {}

  async dashboard(organizationId: string, range?: { from?: string; to?: string }, locale: Locale = 'en') {
    await this.evidence.expireOverdue(organizationId);
    const controls = await this.prisma.control.findMany({
      where: { organizationId },
      include: { evidence: { include: { evidence: true } }, standard: true },
    });
    const snapshot = computeCompliance(
      controls.map((control) => ({
        controlId: control.id,
        status: control.status,
        evidence: control.evidence.map((item) => ({
          status: item.evidence.status,
          validUntil: item.evidence.validUntil,
        })),
      })),
    );

    const pendingReviews = await this.prisma.evidence.count({
      where: { organizationId, status: 'UNDER_REVIEW', deletedAt: null },
    });
    const openFindings = await this.prisma.finding.count({
      where: { organizationId, status: { in: ['OPEN', 'IN_REMEDIATION', 'PENDING_VALIDATION'] } },
    });

    const missingControls = controls
      .filter((control) => control.status === 'ACTIVE')
      .filter(
        (control) =>
          !control.evidence.some(
            (item) =>
              item.evidence.status === 'APPROVED' &&
              (!item.evidence.validUntil || item.evidence.validUntil.getTime() >= Date.now()),
          ),
      )
      .map((control) => ({
        id: control.id,
        code: control.code,
        title: control.title,
        standard: control.standard.code,
      }));

    const expiredEvidence = await this.prisma.evidence.findMany({
      where: { organizationId, status: 'EXPIRED', deletedAt: null },
      select: { id: true, title: true, validUntil: true },
    });

    const analytics = await this.analytics(organizationId, controls, range);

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
      evidence: Array<{ evidence: { status: string; validUntil: Date | null } }>;
    }>,
    range?: { from?: string; to?: string },
  ) {
    const from = range?.from ? startOfLocalDay(range.from) : new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
    const to = range?.to ? endOfLocalDay(range.to) : new Date();
    const [evidenceRows, findingRows, findingStatusRows, auditRows, documentRows, remediationRows, logs, expiringSoon] = await Promise.all([
      this.prisma.evidence.groupBy({
        by: ['status'],
        where: { organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.finding.groupBy({
        by: ['severity'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.finding.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.audit.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.document.groupBy({
        by: ['status'],
        where: { organizationId, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.remediation.groupBy({
        by: ['status'],
        where: { finding: { organizationId } },
        _count: { _all: true },
      }),
      this.prisma.auditLog.findMany({
        where: {
          organizationId,
          createdAt: { gte: from, lte: to },
        },
        select: { createdAt: true },
      }),
      this.prisma.evidence.findMany({
        where: {
          organizationId,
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
              item.evidence.status === 'APPROVED' &&
              (!item.evidence.validUntil || item.evidence.validUntil.getTime() >= Date.now()),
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
    const dayCount = Math.max(1, Math.round((endDay.getTime() - startDay.getTime()) / (24 * 60 * 60 * 1000)) + 1);
    const days = Array.from({ length: Math.min(dayCount, 31) }, (_, index) => {
      const date = new Date(startDay);
      date.setDate(startDay.getDate() + index);
      return date;
    });
    const activityByDay = days.map((day) => {
      const next = new Date(day);
      next.setDate(day.getDate() + 1);
      return {
        date: localIsoDate(day),
        count: logs.filter((log) => log.createdAt >= day && log.createdAt < next).length,
      };
    });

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
