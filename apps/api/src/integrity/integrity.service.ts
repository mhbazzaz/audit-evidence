import { filtersFor } from '../access/filters';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { canonicalManifest, sha256, signDigest, verifyExportPackage } from '../domain/integrity';

@Injectable()
export class IntegrityService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async record(input: { organizationId: string; resourceType: string; resourceId: string; action: string; actorId?: string; digest?: string; metadata?: Prisma.InputJsonValue }) {
    return this.prisma.custodyEvent.create({ data: input });
  }

  ledger(organizationId: string, resourceId?: string) {
    return this.prisma.custodyEvent.findMany({
      where: { organizationId, ...(resourceId ? { resourceId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  holds(organizationId: string) {
    return this.prisma.legalHold.findMany({ where: { organizationId }, orderBy: { createdAt: 'desc' } });
  }

  async placeHold(user: AuthUser, body: { resourceType: string; resourceId: string; reason: string }) {
    if (!body.reason?.trim()) throw new BadRequestException('A hold reason is required');
    const hold = await this.prisma.legalHold.create({
      data: {
        organizationId: user.organizationId,
        resourceType: body.resourceType,
        resourceId: body.resourceId,
        reason: body.reason.trim(),
        placedById: user.id,
      },
    });
    await this.record({ organizationId: user.organizationId, resourceType: body.resourceType, resourceId: body.resourceId, action: 'HOLD', actorId: user.id });
    return hold;
  }

  async releaseHold(user: AuthUser, id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('A release reason is required');
    const hold = await this.prisma.legalHold.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!hold) throw new NotFoundException('Legal hold not found');
    const updated = await this.prisma.legalHold.update({
      where: { id },
      data: { releasedAt: new Date(), releaseReason: reason.trim(), releasedById: user.id },
    });
    await this.record({ organizationId: user.organizationId, resourceType: hold.resourceType, resourceId: hold.resourceId, action: 'HOLD_RELEASE', actorId: user.id });
    return updated;
  }

  async exportEvidence(user: AuthUser, evidenceId: string) {
    const evidence = await this.prisma.evidence.findFirst({
      where: { id: evidenceId, ...(await filtersFor(this.prisma, user)).evidence },
      include: { currentSubmission: { include: { documents: true } } },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    const capabilities = await this.storage.capabilities();
    if (process.env.RETENTION_REQUIRED === 'true' && !capabilities.worm) {
      throw new BadRequestException('Mandatory retention is unavailable on this storage provider');
    }
    const documents = evidence.currentSubmission?.documents ?? [];
    const contentDigest = await this.checkBytes(documents);
    const manifest = {
      version: 1,
      evidenceId: evidence.id,
      submissionId: evidence.currentSubmissionId,
      documents: documents.map((item) => ({ documentId: item.documentId, documentVersionId: item.documentVersionId, checksum: item.checksum })),
      contentDigest,
      exportedAt: new Date().toISOString(),
    };
    const digest = sha256(canonicalManifest(manifest));
    const signature = signDigest(digest);
    if (process.env.SIGNING_REQUIRED === 'true' && !signature) {
      throw new BadRequestException('Mandatory signing is unavailable');
    }
    const status = verifyExportPackage({ manifest, digest, signature, bytesDigest: contentDigest }).state.toUpperCase();
    const record = await this.prisma.integrityExport.create({
      data: {
        organizationId: user.organizationId,
        evidenceId,
        submissionId: evidence.currentSubmissionId,
        manifest,
        digest,
        signature,
        status,
        createdById: user.id,
      },
    });
    await this.record({
      organizationId: user.organizationId,
      resourceType: 'evidence',
      resourceId: evidenceId,
      action: 'EXPORT',
      actorId: user.id,
      digest,
    });
    return { ...record, capabilities };
  }

  private async checkBytes(documents: { storageKey: string; checksum: string; sizeBytes: number }[]) {
    if (!documents.length) throw new BadRequestException('No pinned files to verify');
    const hashes: string[] = [];
    for (const file of documents) {
      const bytes = await this.storage.get(file.storageKey);
      const digest = sha256(bytes);
      if (digest !== file.checksum || bytes.length !== file.sizeBytes) {
        throw new BadRequestException('Pinned file failed integrity check');
      }
      hashes.push(digest);
    }
    return sha256(hashes.sort().join('|'));
  }

  async verify(user: AuthUser, id: string, bytesDigest?: string) {
    const { organizationId } = user;
    const record = await this.prisma.integrityExport.findFirst({ where: { id, organizationId } });
    if (!record) throw new NotFoundException('Export not found');
    const submission = record.submissionId && await this.prisma.evidenceSubmission.findFirst({
      where: { id: record.submissionId, organizationId, evidenceId: record.evidenceId, evidence: (await filtersFor(this.prisma, user)).evidence },
      include: { documents: true },
    });
    if (!submission) throw new NotFoundException('Submission not found');
    let actual: string;
    try {
      actual = await this.checkBytes(submission.documents);
    } catch (error) {
      return error instanceof BadRequestException ? { state: 'invalid', reason: error.message } : { state: 'unverifiable', reason: 'File unavailable' };
    }
    if (bytesDigest !== undefined && bytesDigest !== actual) return { state: 'invalid', reason: 'Content mismatch' };
    return verifyExportPackage({
      manifest: record.manifest,
      digest: record.digest,
      signature: record.signature,
      bytesDigest: actual,
    });
  }

  verifyOffline(body: { manifest: unknown; digest: string; signature?: string; publicPem?: string; bytesDigest?: string }) {
    if (!body.bytesDigest) return { state: 'unverifiable', reason: 'Content digest required' };
    return verifyExportPackage({ ...body, publicPem: undefined });
  }

  async purge(user: AuthUser, dryRun = true) {
    const days = Number(process.env.EVIDENCE_RETENTION_DAYS);
    if (!Number.isSafeInteger(days) || days < 1 || days > 36500) {
      throw new BadRequestException('Configure EVIDENCE_RETENTION_DAYS before purge');
    }
    const cutoff = new Date(Date.now() - days * 86400000);
    const { organizationId } = user;
    const visible = (await filtersFor(this.prisma, user)).evidence;
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "LegalHold" IN SHARE MODE`;
      const holds = await tx.legalHold.findMany({ where: { organizationId, releasedAt: null } });
      const held = new Set(holds.map(row => row.resourceId));
      const rows = await tx.evidence.findMany({
        where: { ...visible, deletedAt: { lte: cutoff } },
        select: { id: true, documents: { select: { documentId: true } }, submissions: { select: { id: true } } },
      });
      const eligible: string[] = [], blocked: string[] = [], retained: string[] = [];
      for (const row of rows) {
        if (held.has(row.id) || row.documents.some(d => held.has(d.documentId)) || row.submissions.some(s => held.has(s.id))) {
          blocked.push(row.id);
          continue;
        }
        // Document objects have independent retention and may be shared across evidence.
        if (row.documents.length || row.submissions.length) {
          retained.push(row.id);
          continue;
        }
        eligible.push(row.id);
        if (!dryRun) {
          await tx.evidence.delete({ where: { id: row.id, organizationId, deletedAt: { lte: cutoff }, documents: { none: {} }, submissions: { none: {} } } });
          await tx.custodyEvent.create({ data: { organizationId, resourceType: 'evidence', resourceId: row.id, action: 'PURGE', actorId: user.id } });
        }
      }
      return { dryRun, held: blocked, retained, eligible, purged: dryRun ? [] : eligible };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  capabilities() {
    return this.storage.capabilities();
  }
}
