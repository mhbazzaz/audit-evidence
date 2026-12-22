import { filtersFor } from '../access/filters';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { addBusinessHours, isOverdue } from '../domain/sla';
import { NotificationsService } from '../notifications/notifications.service';
import { parseBusinessDate } from '../domain/calendar';
import { startOfLocalDay } from '../common/dates';

@Injectable()
export class SlaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  list(organizationId: string) {
    return this.prisma.slaPolicy.findMany({
      where: { organizationId },
      orderBy: [{ name: 'asc' }, { revision: 'desc' }],
    });
  }

  holidays(organizationId: string) {
    return this.prisma.holiday.findMany({ where: { organizationId }, orderBy: { day: 'asc' } });
  }

  async createPolicy(
    user: AuthUser,
    body: { name: string; appliesTo: string; hours: number; reminderHours?: number; severity?: string },
  ) {
    if (!body.name?.trim() || !body.hours) throw new BadRequestException('Policy name and hours are required');
    const last = await this.prisma.slaPolicy.findFirst({
      where: { organizationId: user.organizationId, name: body.name.trim() },
      orderBy: { revision: 'desc' },
    });
    if (last) {
      await this.prisma.slaPolicy.updateMany({
        where: { organizationId: user.organizationId, name: body.name.trim(), active: true },
        data: { active: false },
      });
    }
    return this.prisma.slaPolicy.create({
      data: {
        organizationId: user.organizationId,
        name: body.name.trim(),
        revision: (last?.revision ?? 0) + 1,
        appliesTo: body.appliesTo,
        hours: body.hours,
        reminderHours: body.reminderHours ?? 24,
        severity: body.severity,
      },
    });
  }

  async addHoliday(user: AuthUser, body: { day: string; name: string }) {
    return this.prisma.holiday.create({
      data: {
        organizationId: user.organizationId,
        day: startOfLocalDay(parseBusinessDate(body.day.slice(0, 10))),
        name: body.name,
      },
    });
  }

  async simulate(organizationId: string, body: { start: string; hours: number; pauseHours?: number }) {
    const policy = await this.activePolicy(organizationId, 'REQUEST');
    const holidays = (await this.holidays(organizationId)).map((item) => item.day.toISOString().slice(0, 10));
    const start = new Date(body.start);
    const due = addBusinessHours(start, body.hours + (body.pauseHours ?? 0), policy.weekendDays.split(',').map(Number), holidays, policy.timezone);
    return { start, due, holidays, weekendDays: policy.weekendDays, policyRevision: policy.revision };
  }

  async tick(organizationId: string) {
    const now = new Date();
    const policies = await this.prisma.slaPolicy.findMany({ where: { organizationId, active: true }, orderBy: { revision: 'desc' } });
    const obligations: Array<{ id: string; type: string; ownerId: string; dueDate: Date; href: string; severity?: string }> = [];
    const requests = await this.prisma.auditRequest.findMany({ where: { organizationId, status: { in: ['OPEN','IN_PROGRESS','SUBMITTED','REJECTED'] } } });
    for (const row of requests) {
      if (row.pausedUntil && row.pausedUntil > now) continue;
      obligations.push({ ...row, type: row.status === 'SUBMITTED' ? 'REVIEW' : 'REQUEST', href: '/requests/' + row.id });
    }
    const findings = await this.prisma.finding.findMany({ where: { organizationId, status: { in: ['OPEN','IN_REMEDIATION','PENDING_VALIDATION'] } } });
    for (const finding of findings) obligations.push({ ...finding, type: 'FINDING', href: '/findings/' + finding.id });
    const actions = await this.prisma.remediation.findMany({ where: { finding: { organizationId, status: { not: 'CLOSED' } }, status: { in: ['OPEN','IN_PROGRESS','OVERDUE'] } }, include: { finding: true } });
    for (const action of actions) obligations.push({ ...action, type: 'REMEDIATION', severity: action.finding.severity, href: '/findings/' + action.findingId });
    let sent = 0;
    for (const item of obligations) {
      const policy = policies.find(row => row.appliesTo === item.type && row.severity && row.severity === item.severity)
        ?? policies.find(row => row.appliesTo === item.type && !row.severity)
        ?? policies.find(row => row.appliesTo === 'REQUEST' && !row.severity);
      if (!policy) continue;
      const overdue = isOverdue(item.dueDate, 'OPEN', now);
      if (!overdue && now.getTime() < item.dueDate.getTime() - policy.reminderHours * 3600000) continue;
      sent += await this.prisma.$transaction(async tx => {
        const claim = await tx.slaReminder.createMany({ skipDuplicates: true, data: [{
          organizationId, policyId: policy.id, obligationType: item.type, obligationId: item.id,
          threshold: overdue ? 'overdue' : 'reminder', recipientId: item.ownerId,
        }] });
        if (claim.count) await tx.notification.create({ data: {
          organizationId, userId: item.ownerId, title: item.type + (overdue ? ' overdue' : ' due soon'),
          body: item.dueDate.toISOString(), href: item.href,
        } });
        return claim.count;
      });
    }
    return { sent };
  }

  async pause(user: AuthUser, requestId: string, until: string) {
    const request = await this.prisma.auditRequest.findFirst({
      where: { id: requestId, ...(await filtersFor(this.prisma, user)).request },
    });
    if (!request) throw new NotFoundException('Audit request not found');
    const pausedUntil = new Date(until);
    const extension = pausedUntil.getTime() - Math.max(Date.now(), request.pausedUntil?.getTime() ?? 0);
    if (!Number.isFinite(extension) || extension <= 0 || request.status === 'ACCEPTED') throw new BadRequestException('Invalid pause');
    return this.prisma.auditRequest.update({
      where: { id: requestId, updatedAt: request.updatedAt },
      data: { pausedUntil, originalDueDate: request.originalDueDate ?? request.dueDate, dueDate: new Date(request.dueDate.getTime() + extension) },
    });
  }

  private async activePolicy(organizationId: string, appliesTo: string) {
    const policy = await this.prisma.slaPolicy.findFirst({
      where: { organizationId, appliesTo, active: true },
      orderBy: { revision: 'desc' },
    });
    if (!policy) throw new NotFoundException('SLA policy not found');
    return policy;
  }
}
