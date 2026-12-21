import { requireReferences } from '../common/references';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EvidenceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { evidenceDates, endOfLocalDay, startOfLocalDay } from '../common/dates';
import { assertTransition, canSubmit } from '../domain/evidence-lifecycle';
import { AuditLogService } from '../audit-log/audit-log.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../auth/auth.types';
import { WORKFLOW_ENGINE, WorkflowEngine } from '../workflows/workflow.engine';

@Injectable()
export class EvidenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly notifications: NotificationsService,
    @Inject(WORKFLOW_ENGINE) private readonly workflows: WorkflowEngine,
  ) {}

  async list(
    organizationId: string,
    query: { page?: string; pageSize?: string; q?: string; status?: string; from?: string; to?: string },
  ) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      deletedAt: null,
      ...(query.status ? { status: query.status as EvidenceStatus } : {}),
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' as const } } : {}),
      ...(query.from || query.to
        ? {
            validUntil: {
              ...(query.from ? { gte: startOfLocalDay(query.from) } : {}),
              ...(query.to ? { lte: endOfLocalDay(query.to) } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.evidence.findMany({
        where,
        include: {
          owner: true,
          controls: { include: { control: true } },
          documents: { include: { document: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.evidence.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async get(organizationId: string, id: string) {
    const evidence = await this.prisma.evidence.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: {
        owner: true,
        controls: { include: { control: { include: { standard: true } } } },
        documents: { include: { document: { include: { versions: { orderBy: { version: 'desc' }, take: 1 } } } } },
        history: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    return evidence;
  }

  async create(
    user: AuthUser,
    body: {
      title: string;
      description?: string;
      validFrom?: string;
      validUntil?: string;
      controlIds?: string[];
      documentIds?: string[];
    },
    ip?: string,
  ) {
    await requireReferences(body.controlIds ?? [], ids =>
      this.prisma.control.count({ where: { id: { in: ids }, organizationId: user.organizationId } }),
    );
    await requireReferences(body.documentIds ?? [], ids =>
      this.prisma.document.count({ where: { id: { in: ids }, organizationId: user.organizationId, deletedAt: null } }),
    );
    const evidence = await this.prisma.evidence.create({
      data: {
        organizationId: user.organizationId,
        title: body.title,
        description: body.description,
        ownerId: user.id,
        ...evidenceDates(body),
        controls: body.controlIds?.length
          ? { create: body.controlIds.map((controlId) => ({ controlId })) }
          : undefined,
        documents: body.documentIds?.length
          ? { create: body.documentIds.map((documentId) => ({ documentId })) }
          : undefined,
        history: { create: { toStatus: 'DRAFT', actorId: user.id, comment: 'Created' } },
      },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'evidence.create',
      resource: 'evidence',
      resourceId: evidence.id,
      ip,
      after: evidence,
    });
    return this.get(user.organizationId, evidence.id);
  }

  async update(
    user: AuthUser,
    id: string,
    body: { title?: string; description?: string; validFrom?: string; validUntil?: string },
  ) {
    const current = await this.get(user.organizationId, id);
    if (current.status !== 'DRAFT' && current.status !== 'REJECTED') {
      throw new BadRequestException('Only draft or rejected evidence can be edited');
    }
    await this.prisma.evidence.update({
      where: { id, organizationId: user.organizationId, status: current.status, deletedAt: null },
      data: {
        title: body.title,
        description: body.description,
        ...evidenceDates(body, current),
        status: current.status === 'REJECTED' ? 'DRAFT' : current.status,
      },
    });
    return this.get(user.organizationId, id);
  }

  async mapControl(user: AuthUser, id: string, controlId: string) {
    await this.get(user.organizationId, id);
    const control = await this.prisma.control.findFirst({ where: { id: controlId, organizationId: user.organizationId } });
    if (!control) throw new NotFoundException('Control not found');
    await this.prisma.evidenceControl.upsert({
      where: { evidenceId_controlId: { evidenceId: id, controlId } },
      update: {},
      create: { evidenceId: id, controlId },
    });
    return this.get(user.organizationId, id);
  }

  async attachDocument(user: AuthUser, id: string, documentId: string) {
    await this.get(user.organizationId, id);
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId: user.organizationId, deletedAt: null },
    });
    if (!document) throw new NotFoundException('Document not found');
    await this.prisma.evidenceDocument.upsert({
      where: { evidenceId_documentId: { evidenceId: id, documentId } },
      update: {},
      create: { evidenceId: id, documentId },
    });
    return this.get(user.organizationId, id);
  }

  async submit(user: AuthUser, id: string, ip?: string) {
    const current = await this.get(user.organizationId, id);
    const check = canSubmit({
      status: current.status,
      controlCount: current.controls.length,
      documentCount: current.documents.length,
    });
    if (!check.ok) throw new BadRequestException(check.reason);
    assertTransition(current.status, 'SUBMITTED');
    await this.prisma.$transaction(async tx => {
      await this.transition(tx, user, id, 'DRAFT', 'SUBMITTED', 'Submitted for review');
      await this.transition(tx, user, id, 'SUBMITTED', 'UNDER_REVIEW', 'Moved to review');
    });
    await this.workflows.start({
      organizationId: user.organizationId,
      type: 'evidence-approval',
      businessKey: id,
      payload: { evidenceId: id },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'evidence.submit',
      resource: 'evidence',
      resourceId: id,
      ip,
    });
    const reviewers = await this.prisma.user.findMany({
      where: {
        organizationId: user.organizationId,
        roles: { some: { role: { permissions: { some: { permission: { code: 'evidence.approve' } } } } } },
      },
    });
    for (const reviewer of reviewers) {
      await this.notifications.notify({
        organizationId: user.organizationId,
        userId: reviewer.id,
        title: 'Evidence ready for review',
        body: current.title,
        href: `/evidence/${id}`,
      });
    }
    return this.get(user.organizationId, id);
  }

  async approve(user: AuthUser, id: string, comment?: string, ip?: string) {
    const current = await this.get(user.organizationId, id);
    if (current.status !== 'UNDER_REVIEW') throw new BadRequestException('Evidence is not under review');
    await this.prisma.$transaction(tx =>
      this.transition(tx, user, id, 'UNDER_REVIEW', 'APPROVED', comment ?? 'Approved', comment),
    );
    await this.workflows.advance({
      organizationId: user.organizationId,
      type: 'evidence-approval',
      businessKey: id,
      event: 'approve',
    });
    await this.notifications.notify({
      organizationId: user.organizationId,
      userId: current.ownerId,
      title: 'Evidence approved',
      body: current.title,
      href: `/evidence/${id}`,
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'evidence.approve',
      resource: 'evidence',
      resourceId: id,
      ip,
      before: { status: current.status },
      after: { status: 'APPROVED' },
    });
    return this.get(user.organizationId, id);
  }

  async reject(user: AuthUser, id: string, comment: string, ip?: string) {
    const current = await this.get(user.organizationId, id);
    if (current.status !== 'UNDER_REVIEW') throw new BadRequestException('Evidence is not under review');
    if (!comment?.trim()) throw new BadRequestException('A rejection comment is required');
    await this.prisma.$transaction(tx =>
      this.transition(tx, user, id, 'UNDER_REVIEW', 'REJECTED', comment, comment),
    );
    await this.workflows.advance({
      organizationId: user.organizationId,
      type: 'evidence-approval',
      businessKey: id,
      event: 'reject',
    });
    await this.notifications.notify({
      organizationId: user.organizationId,
      userId: current.ownerId,
      title: 'Evidence rejected',
      body: comment,
      href: `/evidence/${id}`,
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'evidence.reject',
      resource: 'evidence',
      resourceId: id,
      ip,
      after: { status: 'REJECTED', comment },
    });
    return this.get(user.organizationId, id);
  }

  async expireOverdue(organizationId: string) {
    const items = await this.prisma.evidence.findMany({
      where: {
        organizationId,
        status: 'APPROVED',
        validUntil: { lt: new Date() },
        deletedAt: null,
      },
    });
    let expired = 0;
    for (const item of items) {
      expired += await this.prisma.$transaction(async tx => {
        const result = await tx.evidence.updateMany({
          where: { id: item.id, organizationId, status: 'APPROVED', deletedAt: null, validUntil: { lt: new Date() } },
          data: { status: 'EXPIRED' },
        });
        if (!result.count) return 0;
        await tx.evidenceHistory.create({
          data: { evidenceId: item.id, fromStatus: 'APPROVED', toStatus: 'EXPIRED', comment: 'Validity ended' },
        });
        return 1;
      });
    }
    return { expired };
  }

  private async transition(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    id: string,
    from: EvidenceStatus,
    to: EvidenceStatus,
    comment: string,
    reviewComment?: string,
  ) {
    assertTransition(from, to);
    const reviewed = to === 'APPROVED' || to === 'REJECTED';
    const result = await tx.evidence.updateMany({
      where: { id, organizationId: user.organizationId, status: from, deletedAt: null },
      data: {
        status: to,
        submittedAt: to === 'SUBMITTED' ? new Date() : undefined,
        ...(reviewed ? { reviewedAt: new Date(), reviewedById: user.id, reviewComment: reviewComment ?? null } : {}),
      },
    });
    if (!result.count) throw new BadRequestException('Evidence status changed. Reload and retry.');
    await tx.evidenceHistory.create({
      data: { evidenceId: id, fromStatus: from, toStatus: to, actorId: user.id, comment },
    });
  }
}
