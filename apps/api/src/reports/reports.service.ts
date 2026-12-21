import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { AuthUser } from '../auth/auth.types';
import type { Locale } from '../common/locale';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async persona(
    user: AuthUser,
    persona: string,
    range: { from?: string; to?: string } | undefined,
    locale: Locale,
  ) {
    const dashboard = await this.compliance.dashboard(user.organizationId, range, locale);
    const overdueRequests = await this.prisma.auditRequest.count({
      where: {
        organizationId: user.organizationId,
        dueDate: { lt: new Date() },
        status: { notIn: ['ACCEPTED'] },
      },
    });
    const assessments = await this.prisma.evidenceAssessment.findMany({
      where: { organizationId: user.organizationId, complete: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const qualityMean = assessments.length
      ? assessments.reduce((sum, item) => sum + (item.weightedMean ?? 0), 0) / assessments.length
      : null;
    return {
      persona,
      asOf: new Date().toISOString(),
      calculationRev: 1,
      readiness: {
        covered: dashboard.covered,
        applicable: dashboard.applicable,
        value: dashboard.applicable ? dashboard.covered / dashboard.applicable : null,
        display: dashboard.readinessPercent,
      },
      overdueRequests,
      qualityMean,
      openFindings: dashboard.openFindings,
      pendingReviews: dashboard.pendingReviews,
      dashboard,
    };
  }

  async snapshot(user: AuthUser, persona: string, range: { from?: string; to?: string } | undefined, locale: Locale) {
    const payload = await this.persona(user, persona, range, locale);
    return this.prisma.reportSnapshot.create({
      data: {
        organizationId: user.organizationId,
        persona,
        filters: range ?? {},
        payload,
        createdById: user.id,
      },
    });
  }

  async exportCsv(user: AuthUser, snapshotId: string) {
    const snapshot = await this.prisma.reportSnapshot.findFirst({
      where: { id: snapshotId, organizationId: user.organizationId },
    });
    if (!snapshot) throw new NotFoundException('Report snapshot not found');
    const payload = snapshot.payload as { readiness?: { covered: number; applicable: number; display: number | null } };
    const rows = [
      ['metric', 'value'],
      ['covered', String(payload.readiness?.covered ?? '')],
      ['applicable', String(payload.readiness?.applicable ?? '')],
      ['readiness', payload.readiness?.display == null ? 'N/A' : String(payload.readiness.display)],
    ];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
  }
}
