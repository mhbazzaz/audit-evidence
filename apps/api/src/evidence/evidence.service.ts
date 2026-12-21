import { requireReferences } from '../common/references';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EvidenceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { evidenceDates, endOfLocalDay, startOfLocalDay } from '../common/dates';
import { assertTransition, canSubmit } from '../domain/evidence-lifecycle';
import { AuditLogService } from '../audit-log/audit-log.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DocumentsService } from '../documents/documents.service';
import { AuthUser } from '../auth/auth.types';
import { WORKFLOW_ENGINE, WorkflowEngine } from '../workflows/workflow.engine';
import { ScopeService } from '../access/scope.service';
import { assertIndependentReview } from '../access/sod';
import { OutboxService } from '../events/outbox.service';

const submissionInclude = {
  submittedBy: { select: { id: true, displayName: true } },
  reviewedBy: { select: { id: true, displayName: true } },
  documents: { orderBy: { documentTitle: 'asc' as const } },
  controls: { orderBy: { controlCode: 'asc' as const } },
} satisfies Prisma.EvidenceSubmissionInclude;

@Injectable()
export class EvidenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly notifications: NotificationsService,
    @Inject(WORKFLOW_ENGINE) private readonly workflows: WorkflowEngine,
    private readonly documents: DocumentsService,
    private readonly scope?: ScopeService,
    private readonly outbox?: OutboxService,
  ) {}

  async list(
    organizationId: string,
    query: { page?: string; pageSize?: string; q?: string; status?: string; from?: string; to?: string },
    user?: AuthUser,
  ) {
    const { page, pageSize, skip, take } = parsePage(query);
    const scoped = user && this.scope ? this.scope.recordWhere(await this.scope.resolve(user)) : { organizationId };
    const where = {
      ...scoped,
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

  async get(organizationId: string, id: string, user?: AuthUser) {
    const scoped = user && this.scope ? this.scope.recordWhere(await this.scope.resolve(user)) : { organizationId };
    const evidence = await this.prisma.evidence.findFirst({
      where: { id, deletedAt: null, ...scoped },
      include: {
        owner: true,
        classification: true,
        controls: { include: { control: { include: { standard: true } } } },
        documents: { include: { document: { include: { versions: { orderBy: { version: 'desc' }, take: 1 } } } } },
        history: { orderBy: { createdAt: 'asc' } },
        currentSubmission: { include: submissionInclude },
      },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    return this.present(evidence);
  }

  async listSubmissions(organizationId: string, id: string, user?: AuthUser) {
    await this.requireEvidence(organizationId, id, user);
    const items = await this.prisma.evidenceSubmission.findMany({
      where: { evidenceId: id, organizationId },
      include: submissionInclude,
      orderBy: { revision: 'desc' },
    });
    return { items, total: items.length };
  }

  async exportReview(organizationId: string, id: string, user?: AuthUser) {
    const evidence = await this.get(organizationId, id, user);
    const submission = evidence.currentSubmission;
    if (!submission) {
      throw new BadRequestException('No submission revision is available for export');
    }
    return {
      evidenceId: evidence.id,
      title: evidence.title,
      status: evidence.status,
      exportedAt: new Date().toISOString(),
      submission: {
        id: submission.id,
        revision: submission.revision,
        integrity: submission.integrity,
        submittedAt: submission.submittedAt,
        submittedBy: submission.submittedBy,
        reviewDecision: submission.reviewDecision,
        reviewComment: submission.reviewComment,
        documents: submission.documents.map((document) => ({
          documentId: document.documentId,
          documentVersionId: document.documentVersionId,
          title: document.documentTitle,
          version: document.version,
          fileName: document.fileName,
          checksum: document.checksum,
          storageKey: document.storageKey,
        })),
        controls: submission.controls,
      },
    };
  }

  async downloadSubmissionDocument(
    organizationId: string,
    evidenceId: string,
    submissionId: string,
    documentVersionId: string,
    user?: AuthUser,
  ) {
    await this.requireEvidence(organizationId, evidenceId, user);
    const pinned = await this.prisma.evidenceSubmissionDocument.findFirst({
      where: {
        documentVersionId,
        submissionId,
        submission: { id: submissionId, evidenceId, organizationId },
      },
    });
    if (!pinned) throw new NotFoundException('Version not found');
    return this.documents.downloadVersion(organizationId, documentVersionId);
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
    const unitId = this.scope ? await this.scope.defaultUnitId(user) : user.primaryUnitId ?? null;
    const evidence = await this.prisma.evidence.create({
      data: {
        organizationId: user.organizationId,
        title: body.title,
        description: body.description,
        ownerId: user.id,
        unitId,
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
    return this.get(user.organizationId, evidence.id, user);
  }

  async update(
    user: AuthUser,
    id: string,
    body: { title?: string; description?: string; validFrom?: string; validUntil?: string },
  ) {
    const current = await this.get(user.organizationId, id, user);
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
    return this.get(user.organizationId, id, user);
  }

  async mapControl(user: AuthUser, id: string, controlId: string) {
    const current = await this.requireEditable(user.organizationId, id, user);
    const control = await this.prisma.control.findFirst({ where: { id: controlId, organizationId: user.organizationId } });
    if (!control) throw new NotFoundException('Control not found');
    await this.prisma.evidenceControl.upsert({
      where: { evidenceId_controlId: { evidenceId: current.id, controlId } },
      update: {},
      create: { evidenceId: current.id, controlId },
    });
    return this.get(user.organizationId, id, user);
  }

  async attachDocument(user: AuthUser, id: string, documentId: string) {
    const current = await this.requireEditable(user.organizationId, id, user);
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId: user.organizationId, deletedAt: null },
    });
    if (!document) throw new NotFoundException('Document not found');
    await this.prisma.evidenceDocument.upsert({
      where: { evidenceId_documentId: { evidenceId: current.id, documentId } },
      update: {},
      create: { evidenceId: current.id, documentId },
    });
    return this.get(user.organizationId, id, user);
  }

  async submit(user: AuthUser, id: string, ip?: string) {
    const current = await this.get(user.organizationId, id, user);
    const check = canSubmit({
      status: current.status,
      controlCount: current.controls.length,
      documentCount: current.documents.length,
    });
    if (!check.ok) throw new BadRequestException(check.reason);
    assertTransition(current.status, 'SUBMITTED');
    await this.prisma.$transaction(async tx => {
      await this.lockEvidence(tx, user.organizationId, id);
      const submission = await this.pinSubmission(tx, user, id);
      await this.transition(tx, user, id, 'DRAFT', 'SUBMITTED', 'Submitted for review');
      await this.transition(tx, user, id, 'SUBMITTED', 'UNDER_REVIEW', 'Moved to review');
      await tx.evidence.update({
        where: { id },
        data: { currentSubmissionId: submission.id },
      });
      if (this.outbox) {
        await this.outbox.enqueue(tx, {
          organizationId: user.organizationId,
          aggregateType: 'evidence',
          aggregateId: id,
          revision: submission.revision,
          actorId: user.id,
          type: 'evidence.submitted',
          payload: { evidenceId: id, submissionId: submission.id },
        });
      }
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
    return this.get(user.organizationId, id, user);
  }

  async approve(user: AuthUser, id: string, comment?: string, ip?: string) {
    const current = await this.get(user.organizationId, id, user);
    if (current.status !== 'UNDER_REVIEW') throw new BadRequestException('Evidence is not under review');
    await assertIndependentReview(this.prisma, user, {
      ownerId: current.ownerId,
      submittedById: current.currentSubmission?.submittedById,
    });
    await this.prisma.$transaction(async tx => {
      await this.transition(tx, user, id, 'UNDER_REVIEW', 'APPROVED', comment ?? 'Approved', comment);
      await this.recordReview(tx, user, current.currentSubmissionId, 'APPROVED', comment ?? 'Approved');
      if (this.outbox) {
        await this.outbox.enqueue(tx, {
          organizationId: user.organizationId,
          aggregateType: 'evidence',
          aggregateId: id,
          revision: current.currentSubmission?.revision ?? 1,
          actorId: user.id,
          type: 'evidence.approved',
          payload: { evidenceId: id, submissionId: current.currentSubmissionId },
        });
      }
    });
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
      before: { status: current.status, submissionId: current.currentSubmissionId },
      after: { status: 'APPROVED', submissionId: current.currentSubmissionId },
    });
    return this.get(user.organizationId, id, user);
  }

  async reject(user: AuthUser, id: string, comment: string, ip?: string) {
    const current = await this.get(user.organizationId, id, user);
    if (current.status !== 'UNDER_REVIEW') throw new BadRequestException('Evidence is not under review');
    if (!comment?.trim()) throw new BadRequestException('A rejection comment is required');
    await assertIndependentReview(this.prisma, user, {
      ownerId: current.ownerId,
      submittedById: current.currentSubmission?.submittedById,
    });
    await this.prisma.$transaction(async tx => {
      await this.transition(tx, user, id, 'UNDER_REVIEW', 'REJECTED', comment, comment);
      await this.recordReview(tx, user, current.currentSubmissionId, 'REJECTED', comment);
      if (this.outbox) {
        await this.outbox.enqueue(tx, {
          organizationId: user.organizationId,
          aggregateType: 'evidence',
          aggregateId: id,
          revision: current.currentSubmission?.revision ?? 1,
          actorId: user.id,
          type: 'evidence.rejected',
          payload: { evidenceId: id, submissionId: current.currentSubmissionId },
        });
      }
    });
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
      after: { status: 'REJECTED', comment, submissionId: current.currentSubmissionId },
    });
    return this.get(user.organizationId, id, user);
  }

  async reconcile(user: AuthUser, id: string, note: string, ip?: string) {
    if (!note?.trim()) throw new BadRequestException('A reconciliation note is required');
    const current = await this.get(user.organizationId, id, user);
    if (!current.currentSubmission || current.currentSubmission.integrity !== 'UNVERIFIED') {
      throw new BadRequestException('Only an unverified submission can be reconciled');
    }
    await this.prisma.evidenceSubmission.update({
      where: { id: current.currentSubmission.id },
      data: {
        reconciledAt: new Date(),
        reconciledById: user.id,
        reconciliationNote: note.trim(),
      },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'evidence.reconcile',
      resource: 'evidence',
      resourceId: id,
      ip,
      after: { submissionId: current.currentSubmission.id, integrity: 'UNVERIFIED', note: note.trim() },
    });
    return this.get(user.organizationId, id, user);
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

  private present(
    evidence: Prisma.EvidenceGetPayload<{
      include: {
        owner: true;
        classification: true;
        controls: { include: { control: { include: { standard: true } } } };
        documents: { include: { document: { include: { versions: true } } } };
        history: true;
        currentSubmission: { include: typeof submissionInclude };
      };
    }>,
  ) {
    const latestDocuments = evidence.documents.map((row) => {
      const latest = row.document.versions[0] ?? null;
      const reviewed = evidence.currentSubmission?.documents.find((item) => item.documentId === row.document.id);
      return {
        documentId: row.document.id,
        title: row.document.title,
        latestVersion: latest?.version ?? null,
        latestChecksum: latest?.checksum ?? null,
        reviewedVersion: reviewed?.version ?? null,
        reviewedChecksum: reviewed?.checksum ?? null,
        differsFromReviewed: Boolean(reviewed && latest && reviewed.version !== latest.version),
      };
    });
    return {
      ...evidence,
      latestDocuments,
      versionDifference: latestDocuments.some((item) => item.differsFromReviewed),
      reviewIntegrity: evidence.currentSubmission?.integrity ?? (evidence.status === 'DRAFT' ? null : 'UNVERIFIED'),
    };
  }

  private async requireEvidence(organizationId: string, id: string, user?: AuthUser) {
    const scoped = user && this.scope ? this.scope.recordWhere(await this.scope.resolve(user)) : { organizationId };
    const evidence = await this.prisma.evidence.findFirst({
      where: { id, deletedAt: null, ...scoped },
      select: { id: true, status: true },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    return evidence;
  }

  private async requireEditable(organizationId: string, id: string, user?: AuthUser) {
    const evidence = await this.requireEvidence(organizationId, id, user);
    if (evidence.status !== 'DRAFT' && evidence.status !== 'REJECTED') {
      throw new BadRequestException('Only draft or rejected evidence can be edited');
    }
    return evidence;
  }

  private async lockEvidence(tx: Prisma.TransactionClient, organizationId: string, id: string) {
    const rows = await tx.$queryRaw<Array<{ id: string; status: EvidenceStatus }>>`
      SELECT id, status FROM "Evidence"
      WHERE id = ${id}::uuid AND "organizationId" = ${organizationId}::uuid AND "deletedAt" IS NULL
      FOR UPDATE
    `;
    if (!rows[0]) throw new NotFoundException('Evidence not found');
    if (rows[0].status !== 'DRAFT') throw new BadRequestException('Only draft evidence can be submitted');
    return rows[0];
  }

  private async pinSubmission(tx: Prisma.TransactionClient, user: AuthUser, evidenceId: string) {
    const links = await tx.evidenceDocument.findMany({
      where: { evidenceId },
      include: { document: { include: { versions: { orderBy: { version: 'desc' }, take: 1 } } } },
    });
    if (!links.length) throw new BadRequestException('Attach at least one document before submitting');

    for (const link of links) {
      await tx.$queryRaw`
        SELECT id FROM "Document"
        WHERE id = ${link.documentId}::uuid
        FOR UPDATE
      `;
    }

    const pinnedDocuments = [];
    for (const link of links) {
      const document = await tx.document.findFirst({
        where: { id: link.documentId, organizationId: user.organizationId, deletedAt: null },
        include: { versions: { where: { version: link.document.currentVersion } } },
      });
      if (!document) throw new NotFoundException('Document not found');
      const version = document.versions[0];
      if (!version || version.version !== document.currentVersion) {
        throw new BadRequestException('Document version changed. Reload and retry.');
      }
      if (version.status !== 'READY' || document.status !== 'READY') {
        throw new BadRequestException('Document is not ready for review');
      }
      pinnedDocuments.push({
        documentId: document.id,
        documentVersionId: version.id,
        documentTitle: document.title,
        version: version.version,
        fileName: version.fileName,
        mimeType: version.mimeType,
        sizeBytes: version.sizeBytes,
        storageKey: version.storageKey,
        checksum: version.checksum,
      });
    }

    const mapped = await tx.evidenceControl.findMany({
      where: { evidenceId },
      include: { control: { include: { standard: true } } },
    });
    if (!mapped.length) throw new BadRequestException('Map the evidence to at least one control before submitting');
    for (const row of mapped) {
      if (row.control.organizationId !== user.organizationId) throw new NotFoundException('Control not found');
    }

    const last = await tx.evidenceSubmission.findFirst({
      where: { evidenceId },
      orderBy: { revision: 'desc' },
      select: { revision: true },
    });

    return tx.evidenceSubmission.create({
      data: {
        organizationId: user.organizationId,
        evidenceId,
        revision: (last?.revision ?? 0) + 1,
        submittedById: user.id,
        integrity: 'PINNED',
        documents: { create: pinnedDocuments },
        controls: {
          create: mapped.map((row) => ({
            controlId: row.control.id,
            controlCode: row.control.code,
            controlTitle: row.control.title,
            standardId: row.control.standard.id,
            standardCode: row.control.standard.code,
            standardVersion: row.control.standard.version,
          })),
        },
      },
    });
  }

  private async recordReview(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    submissionId: string | null,
    decision: 'APPROVED' | 'REJECTED',
    comment: string,
  ) {
    if (!submissionId) throw new BadRequestException('Submission revision missing. Reconcile before review.');
    const updated = await tx.evidenceSubmission.updateMany({
      where: { id: submissionId, organizationId: user.organizationId, reviewDecision: null },
      data: {
        reviewedAt: new Date(),
        reviewedById: user.id,
        reviewDecision: decision,
        reviewComment: comment,
      },
    });
    if (!updated.count) throw new BadRequestException('Evidence status changed. Reload and retry.');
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
