import { filtersFor } from '../access/filters';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RequestStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { AuthUser } from '../auth/auth.types';
import { NotificationsService } from '../notifications/notifications.service';
import { isOverdue } from '../domain/sla';
import { parseBusinessDate } from '../domain/calendar';
import { startOfLocalDay } from '../common/dates';

const OPEN_STATUSES: RequestStatus[] = ['OPEN', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED', 'OVERDUE'];

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async inbox(user: AuthUser, query: { page?: string; pageSize?: string; mine?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const manager = user.permissions.includes('audit.update') || user.permissions.includes('admin.manage');
    const where = {
      ...(await filtersFor(this.prisma, user)).request,
      ...(manager && query.mine !== 'true' ? {} : { ownerId: user.id }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.auditRequest.findMany({
        where,
        include: { audit: true, control: true, owner: true },
        orderBy: { dueDate: 'asc' },
        skip,
        take,
      }),
      this.prisma.auditRequest.count({ where }),
    ]);
    return pageResult(rows.map((row) => this.present(row)), total, page, pageSize);
  }

  async get(user: AuthUser, id: string) {
    const request = await this.prisma.auditRequest.findFirst({
      where: { id, ...(await filtersFor(this.prisma, user)).request },
      include: {
        audit: true,
        control: true,
        owner: true,
        comments: { orderBy: { createdAt: 'asc' } },
        responses: { include: { documents: { where: { evidence: (await filtersFor(this.prisma, user)).evidence }, include: { evidence: true } } }, orderBy: { revision: 'desc' } },
        extensions: { orderBy: { createdAt: 'desc' } },
        timeline: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!request) throw new NotFoundException('Audit request not found');
    this.assertVisible(user, request);
    const manager = this.isManager(user);
    return {
      ...this.present(request),
      comments: request.comments.filter((comment) => manager || comment.visibility !== 'INTERNAL'),
      responses: request.responses,
      extensions: request.extensions,
      timeline: request.timeline,
    };
  }

  async respond(user: AuthUser, id: string, body: { notes: string; evidenceIds?: string[] }) {
    const request = await this.requireOwnerOrManager(user, id);
    if (!body.notes?.trim()) throw new BadRequestException('A response note is required');
    const evidenceIds = body.evidenceIds ?? [];
    if (evidenceIds.length) {
      const count = await this.prisma.evidence.count({
        where: { id: { in: evidenceIds }, ...(await filtersFor(this.prisma, user)).evidence },
      });
      if (count !== evidenceIds.length) throw new NotFoundException('Evidence not found');
    }
    const last = await this.prisma.auditRequestResponse.findFirst({
      where: { requestId: id },
      orderBy: { revision: 'desc' },
    });
    const response = await this.prisma.auditRequestResponse.create({
      data: {
        organizationId: user.organizationId,
        requestId: id,
        revision: (last?.revision ?? 0) + 1,
        authorId: user.id,
        notes: body.notes.trim(),
        status: 'DRAFT',
        documents: evidenceIds.length ? { create: evidenceIds.map((evidenceId) => ({ evidenceId })) } : undefined,
      },
      include: { documents: true },
    });
    await this.prisma.auditRequest.update({
      where: { id },
      data: { status: request.status === 'OPEN' ? 'IN_PROGRESS' : request.status, currentResponseId: response.id },
    });
    await this.event(id, user.id, 'response.drafted', `Revision ${response.revision}`);
    return this.get(user, id);
  }

  async submit(user: AuthUser, id: string) {
    const request = await this.requireOwnerOrManager(user, id);
    const current = await this.prisma.auditRequestResponse.findFirst({
      where: { requestId: id },
      orderBy: { revision: 'desc' },
      include: { documents: true },
    });
    if (!current) throw new BadRequestException('Create a response before submitting');
    if (!current.documents.length) throw new BadRequestException('Attach at least one evidence item before submitting');
    await this.prisma.auditRequestResponse.update({
      where: { id: current.id },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    });
    await this.prisma.auditRequest.update({ where: { id }, data: { status: 'SUBMITTED' } });
    await this.event(id, user.id, 'response.submitted', `Revision ${current.revision}`);
    const managers = await this.prisma.user.findMany({
      where: {
        organizationId: user.organizationId,
        roles: { some: { role: { permissions: { some: { permission: { code: 'audit.update' } } } } } },
      },
    });
    for (const manager of managers) {
      await this.notifications.notify({
        organizationId: user.organizationId,
        userId: manager.id,
        title: 'Request response submitted',
        body: request.evidenceNeeded,
        href: `/requests/${id}`,
      });
    }
    return this.get(user, id);
  }

  async accept(user: AuthUser, id: string, note?: string) {
    this.requireManager(user);
    await this.get(user, id);
    const current = await this.currentSubmitted(id);
    await this.prisma.auditRequestResponse.update({
      where: { id: current.id },
      data: { status: 'ACCEPTED', decidedAt: new Date(), decidedById: user.id, decisionNote: note ?? 'Accepted' },
    });
    await this.prisma.auditRequest.update({ where: { id }, data: { status: 'ACCEPTED' } });
    await this.event(id, user.id, 'response.accepted', note ?? 'Accepted');
    return this.get(user, id);
  }

  async returnResponse(user: AuthUser, id: string, reason: string) {
    this.requireManager(user);
    if (!reason?.trim()) throw new BadRequestException('A return reason is required');
    await this.get(user, id);
    const current = await this.currentSubmitted(id);
    await this.prisma.auditRequestResponse.update({
      where: { id: current.id },
      data: { status: 'RETURNED', decidedAt: new Date(), decidedById: user.id, decisionNote: reason.trim() },
    });
    await this.prisma.auditRequest.update({ where: { id }, data: { status: 'IN_PROGRESS' } });
    await this.event(id, user.id, 'response.returned', reason.trim());
    return this.get(user, id);
  }

  async reassign(user: AuthUser, id: string, ownerId: string) {
    this.requireManager(user);
    await this.get(user, id);
    const owner = await this.prisma.user.findFirst({ where: { id: ownerId, organizationId: user.organizationId } });
    if (!owner) throw new NotFoundException('User not found');
    await this.prisma.auditRequest.update({ where: { id }, data: { ownerId } });
    await this.event(id, user.id, 'request.reassigned', owner.displayName);
    await this.notifications.notify({
      organizationId: user.organizationId,
      userId: ownerId,
      title: 'Audit evidence requested',
      body: 'A request was reassigned to you',
      href: `/requests/${id}`,
    });
    return this.get(user, id);
  }

  async requestExtension(user: AuthUser, id: string, body: { reason: string; proposedDue: string }) {
    await this.requireOwnerOrManager(user, id);
    if (!body.reason?.trim()) throw new BadRequestException('An extension reason is required');
    return this.prisma.auditRequestExtension.create({
      data: {
        requestId: id,
        requestedBy: user.id,
        reason: body.reason.trim(),
        proposedDue: startOfLocalDay(parseBusinessDate(body.proposedDue.slice(0, 10))),
        status: 'PENDING',
      },
    });
  }

  async decideExtension(user: AuthUser, id: string, extensionId: string, approve: boolean) {
    this.requireManager(user);
    const request = await this.get(user, id);
    const extension = await this.prisma.auditRequestExtension.findFirst({ where: { id: extensionId, requestId: id } });
    if (!extension) throw new NotFoundException('Extension not found');
    await this.prisma.auditRequestExtension.update({
      where: { id: extensionId },
      data: { status: approve ? 'APPROVED' : 'REJECTED', decidedById: user.id, decidedAt: new Date() },
    });
    if (approve) {
      await this.prisma.auditRequest.update({
        where: { id },
        data: { dueDate: extension.proposedDue, originalDueDate: request.originalDueDate ?? request.dueDate },
      });
    }
    await this.event(id, user.id, approve ? 'extension.approved' : 'extension.rejected', extension.reason);
    return this.get(user, id);
  }

  async comment(user: AuthUser, id: string, body: string, visibility = 'PUBLIC') {
    const request = await this.get(user, id);
    if (visibility === 'INTERNAL' && !this.isManager(user)) throw new ForbiddenException('Internal notes require audit update');
    await this.prisma.auditRequestComment.create({
      data: { requestId: request.id, authorId: user.id, body, visibility },
    });
    return this.get(user, id);
  }

  private present<T extends { dueDate: Date; status: string; originalDueDate?: Date | null }>(row: T) {
    return {
      ...row,
      overdue: isOverdue(row.dueDate, row.status),
      originalDueDate: row.originalDueDate ?? row.dueDate,
    };
  }

  private assertVisible(user: AuthUser, request: { ownerId: string; restricted: boolean }) {
    if (this.isManager(user) || request.ownerId === user.id) return;
    if (request.restricted) throw new NotFoundException('Audit request not found');
  }

  private isManager(user: AuthUser) {
    return user.permissions.includes('audit.update') || user.permissions.includes('admin.manage');
  }

  private requireManager(user: AuthUser) {
    if (!this.isManager(user)) throw new ForbiddenException('You do not have permission to perform this action');
  }

  private async requireOwnerOrManager(user: AuthUser, id: string) {
    const request = await this.prisma.auditRequest.findFirst({ where: { id, ...(await filtersFor(this.prisma, user)).request } });
    if (!request) throw new NotFoundException('Audit request not found');
    this.assertVisible(user, request);
    if (request.ownerId !== user.id && !this.isManager(user)) {
      throw new ForbiddenException('You do not have permission to perform this action');
    }
    if (!OPEN_STATUSES.includes(request.status) && request.status !== 'SUBMITTED') {
      throw new BadRequestException('This request is closed');
    }
    return request;
  }

  private async currentSubmitted(id: string) {
    const current = await this.prisma.auditRequestResponse.findFirst({
      where: { requestId: id, status: 'SUBMITTED' },
      orderBy: { revision: 'desc' },
    });
    if (!current) throw new BadRequestException('No submitted response is waiting for review');
    return current;
  }

  private event(requestId: string, actorId: string, type: string, detail: string) {
    return this.prisma.auditRequestEvent.create({ data: { requestId, actorId, type, detail } });
  }
}
