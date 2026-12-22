import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { ComplianceService } from '../compliance/compliance.service';
import { comparableFormulas, percentagePoints, suppressCohort } from '../domain/benchmark';

@Injectable()
export class BenchmarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  list(user: AuthUser) {
    return this.prisma.benchmarkRun.findMany({ where: { organizationId: user.organizationId, cohort: "internal/" + user.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async compare(
    user: AuthUser,
    _body: { current: number | null; prior: number | null; sampleSize: number; formulaVersion?: string; priorFormula?: string; crosswalkApproved?: boolean; cohort?: string },
  ) {
    const minimum = Number(process.env.BENCHMARK_MIN_COHORT ?? 5);
    const dashboard = await this.compliance.dashboard(user.organizationId, undefined, 'en', user);
    const previous = await this.prisma.reportSnapshot.findFirst({
      where: { organizationId: user.organizationId, createdById: user.id },
      orderBy: { createdAt: 'desc' },
    });
    const snapshot = previous?.payload as { readiness?: { display?: number; applicable?: number }; calculationRev?: number } | undefined;
    const current = dashboard.readinessPercent;
    const prior = snapshot?.readiness?.display ?? null;
    const sampleSize = Math.min(dashboard.applicable, snapshot?.readiness?.applicable ?? dashboard.applicable);
    const suppressed = suppressCohort(sampleSize, Number.isSafeInteger(minimum) && minimum > 0 ? minimum : 5);
    const comparable = !previous || comparableFormulas('1', String(snapshot?.calculationRev), false);
    const delta = !comparable || suppressed ? null : percentagePoints(current, prior);
    return this.prisma.benchmarkRun.create({
      data: {
        organizationId: user.organizationId,
        formulaVersion: 'readiness-v1',
        cohort: 'internal/' + user.id,
        sampleSize,
        currentValue: suppressed ? null : current,
        priorValue: suppressed ? null : prior,
        deltaPoints: delta,
        suppressed,
        comparable,
        notes: suppressed
          ? 'Cohort suppressed below the configured threshold'
          : !comparable
            ? 'Scoring versions are incomparable without an approved crosswalk'
            : current === null || prior === null
              ? 'Missing observations stay empty'
              : `Movement is ${delta} percentage points`,
      },
    });
  }
}
