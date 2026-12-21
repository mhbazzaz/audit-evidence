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
    const due = addBusinessHours(start, body.hours + (body.pauseHours ?? 0), policy.weekendDays.split(',').map(Number), holidays);
    return { start, due, holidays, weekendDays: policy.weekendDays, policyRevision: policy.revision };
  }

  async tick(organizationId: string) {
    const policy = await this.activePolicy(organizationId, 'REQUEST');
    const requests = await this.prisma.auditRequest.findMany({
      where: { organizationId, status: { in: ['OPEN', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED'] } },
    });
    let sent = 0;
    const now = new Date();
    for (const request of requests) {
      if (request.pausedUntil && request.pausedUntil > now) continue;
      const overdue = isOverdue(request.dueDate, request.status, now);
      const reminderAt = new Date(request.dueDate.getTime() - policy.reminderHours * 3600_000);
      const threshold = overdue ? 'overdue' : now >= reminderAt ? 'reminder' : null;
      if (!threshold) continue;
      const existing = await this.prisma.slaReminder.findUnique({
        where: {
          organizationId_obligationType_obligationId_policyId_threshold_recipientId: {
            organizationId,
            obligationType: 'REQUEST',
            obligationId: request.id,
            policyId: policy.id,
            threshold,
            recipientId: request.ownerId,
          },
        },
      });
      if (existing) continue;
      await this.prisma.slaReminder.create({
        data: {
          organizationId,
          policyId: policy.id,
          obligationType: 'REQUEST',
          obligationId: request.id,
          threshold,
          recipientId: request.ownerId,
        },
      });
      await this.notifications.notify({
        organizationId,
        userId: request.ownerId,
        title: overdue ? 'Request overdue' : 'Request due soon',
        body: request.evidenceNeeded,
        href: `/requests/${request.id}`,
      });
      sent += 1;
    }
    return { sent };
  }

  async pause(user: AuthUser, requestId: string, until: string) {
    const request = await this.prisma.auditRequest.findFirst({
      where: { id: requestId, organizationId: user.organizationId },
    });
    if (!request) throw new NotFoundException('Audit request not found');
    return this.prisma.auditRequest.update({
      where: { id: requestId },
      data: { pausedUntil: new Date(until) },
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
