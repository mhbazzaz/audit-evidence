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

  list(organizationId: string) {
    return this.prisma.benchmarkRun.findMany({ where: { organizationId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async compare(
    user: AuthUser,
    body: { current: number | null; prior: number | null; sampleSize: number; formulaVersion?: string; priorFormula?: string; crosswalkApproved?: boolean; cohort?: string },
  ) {
    const minimum = Number(process.env.BENCHMARK_MIN_COHORT ?? 5);
    const dashboard = await this.compliance.dashboard(user.organizationId);
    const current = body.current ?? dashboard.readinessPercent;
    const prior = body.prior ?? null;
    const suppressed = suppressCohort(body.sampleSize, minimum);
    const comparable = comparableFormulas(body.formulaVersion ?? 'readiness-v1', body.priorFormula ?? 'readiness-v1', Boolean(body.crosswalkApproved));
    const delta = !comparable || suppressed ? null : percentagePoints(current, prior);
    return this.prisma.benchmarkRun.create({
      data: {
        organizationId: user.organizationId,
        formulaVersion: body.formulaVersion ?? 'readiness-v1',
        cohort: body.cohort ?? 'internal',
        sampleSize: body.sampleSize,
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
