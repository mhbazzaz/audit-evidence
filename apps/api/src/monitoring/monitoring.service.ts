import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { AuditLogService } from '../audit-log/audit-log.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../auth/auth.types';
import {
  evaluateBackup,
  evaluateFreshEvidence,
  evaluatePrivilegedMfa,
  evaluateVulnerability,
  exceptionActive,
  findingKey,
  type Evaluation,
} from '../domain/monitoring';
import { isApprovedAndCurrent } from '../domain/compliance';

const EVALUATORS = ['PRIVILEGED_MFA', 'BACKUP', 'ACCESS_REVIEW', 'VULN_SLA', 'POLICY_REVIEW'] as const;

@Injectable()
export class MonitoringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly notifications: NotificationsService,
  ) {}

  async listRules(organizationId: string, query: { page?: string; pageSize?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.controlTestRule.findMany({ where, orderBy: [{ code: 'asc' }, { revision: 'desc' }], skip, take }),
      this.prisma.controlTestRule.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async createRule(
    user: AuthUser,
    body: { code: string; title: string; evaluator: string; frequency: string; controlId?: string; adapterCode?: string },
  ) {
    if (!EVALUATORS.includes(body.evaluator as (typeof EVALUATORS)[number])) throw new BadRequestException('Evaluator is not allowlisted');
    if (!body.code?.trim() || !body.title?.trim()) throw new BadRequestException('Rule code and title are required');
    const latest = await this.prisma.controlTestRule.findFirst({
      where: { organizationId: user.organizationId, code: body.code.trim() },
      orderBy: { revision: 'desc' },
    });
    if (latest) {
      await this.prisma.controlTestRule.updateMany({
        where: { organizationId: user.organizationId, code: body.code.trim(), active: true },
        data: { active: false },
      });
    }
    return this.prisma.controlTestRule.create({
      data: {
        organizationId: user.organizationId,
        code: body.code.trim(),
        title: body.title.trim(),
        revision: (latest?.revision ?? 0) + 1,
        evaluator: body.evaluator,
        frequency: body.frequency || 'DAILY',
        controlId: body.controlId ?? null,
        adapterCode: body.adapterCode ?? null,
      },
    });
  }

  async tick(organizationId: string) {
    const actor = await this.prisma.user.findFirst({
      where: { organizationId, roles: { some: { role: { permissions: { some: { permission: { code: 'controltest.manage' } } } } } } },
      orderBy: { id: 'asc' },
    });
    if (!actor) return;
    const rules = await this.prisma.controlTestRule.findMany({
      where: { organizationId, active: true },
      include: { runs: { orderBy: { executedAt: 'desc' }, take: 1 } },
    });
    for (const rule of rules) {
      const hours = new Map([['HOURLY', 1], ['DAILY', 24], ['WEEKLY', 168]]).get(rule.frequency.toUpperCase());
      if (!hours || (rule.runs[0] && Date.now() - rule.runs[0].executedAt.getTime() < hours * 3600000)) continue;
      await this.execute({ ...actor, permissions: ['controltest.manage'], roles: [] }, rule.id);
    }
  }

  async simulate(user: AuthUser, id: string) {
    return this.evaluate(user, id, true);
  }

  async execute(user: AuthUser, id: string) {
    return this.evaluate(user, id, false);
  }

  async history(organizationId: string, ruleId: string, query: { page?: string; pageSize?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = { organizationId, ruleId };
    const [items, total] = await Promise.all([
      this.prisma.controlTestRun.findMany({ where, orderBy: { executedAt: 'desc' }, skip, take }),
      this.prisma.controlTestRun.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async addException(user: AuthUser, ruleId: string, body: { rationale: string; expiresAt: string }) {
    if (!body.rationale?.trim()) throw new BadRequestException('An exception rationale is required');
    const rule = await this.requireRule(user.organizationId, ruleId);
    return this.prisma.controlException.create({
      data: {
        organizationId: user.organizationId,
        ruleId: rule.id,
        ownerId: user.id,
        rationale: body.rationale.trim(),
        expiresAt: new Date(body.expiresAt),
      },
    });
  }

  private async evaluate(user: AuthUser, id: string, dryRun: boolean) {
    const rule = await this.requireRule(user.organizationId, id);
    if (!rule.active && !dryRun) throw new BadRequestException("Inactive rule");
    const evaluation = await this.compute(user.organizationId, rule);
    const exception = await this.prisma.controlException.findFirst({
      where: { organizationId: user.organizationId, ruleId: rule.id },
      orderBy: { expiresAt: 'desc' },
    });
    const suppressed = exception ? exceptionActive(exception.expiresAt) : false;
    const inputs = { evaluation, exception: exception ? { id: exception.id, expiresAt: exception.expiresAt, active: suppressed } : null };
    if (dryRun) return { dryRun: true, ruleRevision: rule.revision, ...evaluation, inputs };
    const run = await this.prisma.controlTestRun.create({
      data: {
        organizationId: user.organizationId,
        ruleId: rule.id,
        ruleRevision: rule.revision,
        result: evaluation.result,
        inputs: inputs as Prisma.InputJsonValue,
        denominator: evaluation.denominator,
        reason: evaluation.reason,
      },
    });
    let findingId = run.findingId;
    if (evaluation.result === 'FAIL' && !suppressed) {
      const finding = await this.upsertFinding(user, rule, evaluation.reason);
      if (finding) {
        findingId = finding.id;
        await this.prisma.controlTestRun.update({ where: { id: run.id }, data: { findingId } });
      }
    }
    if (evaluation.result === 'PASS') {
      const key = findingKey(rule.controlId, rule.id, 'org');
      const open = await this.prisma.finding.findFirst({
        where: { organizationId: user.organizationId, monitoringKey: key, status: { in: ['OPEN', 'IN_REMEDIATION'] } },
      });
      if (open) {
        await this.prisma.finding.update({ where: { id: open.id }, data: { status: 'PENDING_VALIDATION' } });
      }
    }
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'control-test.execute',
      resource: 'control-test',
      resourceId: run.id,
      after: { result: evaluation.result, ruleRevision: rule.revision },
    });
    return { ...run, findingId, evaluation, suppressed };
  }

  private async compute(organizationId: string, rule: { evaluator: string; adapterCode: string | null; controlId: string | null }): Promise<Evaluation> {
    if (rule.evaluator === 'ACCESS_REVIEW' || rule.evaluator === 'POLICY_REVIEW') {
      if (!rule.controlId) return { result: 'UNKNOWN', denominator: 0, reason: 'Rule has no control' };
      const links = await this.prisma.evidenceControl.findMany({
        where: { controlId: rule.controlId, evidence: { organizationId, deletedAt: null } },
        include: { evidence: true },
      });
      if (!links.length) return evaluateFreshEvidence(null);
      const current = links.some((item) => isApprovedAndCurrent(item.evidence.status, item.evidence.validUntil, new Date(), item.evidence.validFrom));
      return evaluateFreshEvidence(current);
    }
    if (!rule.adapterCode) return { result: 'UNKNOWN', denominator: 0, reason: 'Missing source' };
    const now = new Date();
    const latest = await this.prisma.collectionRun.findFirst({
      where: { organizationId, connector: { adapterCode: rule.adapterCode, enabled: true, fixtureMode: false, disconnectedAt: null } },
      orderBy: { startedAt: 'desc' },
    });
    const artifact = latest?.status === 'SUCCEEDED' && await this.prisma.collectionArtifact.findFirst({
      where: {
        organizationId, runId: latest.id, connector: { freshnessDeadline: { gt: now } },
        sourceTimestamp: { gte: new Date(now.getTime() - 86400000), lte: now },
      },
      orderBy: { sourceTimestamp: 'desc' },
    });
    if (!artifact) {
      if (rule.evaluator === 'PRIVILEGED_MFA') return evaluatePrivilegedMfa(null);
      if (rule.evaluator === 'BACKUP') return evaluateBackup(null);
      return evaluateVulnerability(null);
    }
    const payload = artifact.payload as Record<string, unknown>;
    if (rule.evaluator === 'PRIVILEGED_MFA') {
      const total = Number(payload.privilegedTotal ?? (payload.accounts as unknown[] | undefined)?.length);
      const enrolled = Number(
        payload.privilegedEnrolled ??
          (Array.isArray(payload.accounts) ? payload.accounts.filter((item) => (item as { mfa?: boolean }).mfa).length : NaN),
      );
      if (!Number.isFinite(total) || !Number.isFinite(enrolled)) return evaluatePrivilegedMfa(null);
      return evaluatePrivilegedMfa({ privilegedTotal: total, privilegedEnrolled: enrolled });
    }
    if (rule.evaluator === 'BACKUP') return evaluateBackup({ criticalSucceeded: payload.criticalSucceeded as boolean | undefined });
    return evaluateVulnerability({ slaBreaches: payload.slaBreaches as number | undefined });
  }

  private async upsertFinding(user: AuthUser, rule: { id: string; controlId: string | null; title: string }, reason: string) {
    const engagement = await this.prisma.audit.findFirst({
      where: { organizationId: user.organizationId, name: 'Continuous monitoring' },
    });
    if (!engagement) {
      await this.notifications.notify({
        organizationId: user.organizationId,
        userId: user.id,
        title: 'Monitoring engagement required',
        body: 'Create the Continuous monitoring engagement before automated findings can be opened.',
        href: '/audits',
      });
      return null;
    }
    const key = findingKey(rule.controlId, rule.id, 'org');
    const existing = await this.prisma.finding.findFirst({ where: { organizationId: user.organizationId, monitoringKey: key } });
    if (existing) {
      if (existing.status === 'CLOSED' || existing.status === 'PENDING_VALIDATION') {
        return this.prisma.finding.update({
          where: { id: existing.id },
          data: { status: 'OPEN', description: reason },
        });
      }
      return existing;
    }
    return this.prisma.finding.create({
      data: {
        organizationId: user.organizationId,
        auditId: engagement.id,
        controlId: rule.controlId,
        severity: 'HIGH',
        description: reason,
        recommendation: `Reassess ${rule.title} after remediation.`,
        ownerId: user.id,
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ruleId: rule.id,
        monitoringKey: key,
        assetKey: 'org',
      },
    });
  }

  private async requireRule(organizationId: string, id: string) {
    const rule = await this.prisma.controlTestRule.findFirst({ where: { id, organizationId } });
    if (!rule) throw new NotFoundException('Control test rule not found');
    return rule;
  }
}
