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
      where: { id: evidenceId, organizationId: user.organizationId, deletedAt: null },
      include: { currentSubmission: { include: { documents: true } } },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    const capabilities = await this.storage.capabilities();
    if (process.env.RETENTION_REQUIRED === 'true' && !capabilities.worm) {
      throw new BadRequestException('Mandatory retention is unavailable on this storage provider');
    }
    const documents = evidence.currentSubmission?.documents ?? [];
    const contentDigest = sha256(documents.map((item) => item.checksum).sort().join('|') || evidence.id);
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
    const status = signature ? 'VERIFIED' : 'UNVERIFIABLE';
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

  async verify(organizationId: string, id: string, bytesDigest?: string) {
    const record = await this.prisma.integrityExport.findFirst({ where: { id, organizationId } });
    if (!record) throw new NotFoundException('Export not found');
    return verifyExportPackage({
      manifest: record.manifest,
      digest: record.digest,
      signature: record.signature,
      bytesDigest,
    });
  }

  verifyOffline(body: { manifest: unknown; digest: string; signature?: string; publicPem?: string; bytesDigest?: string }) {
    return verifyExportPackage(body);
  }

  async purge(user: AuthUser, dryRun = true) {
    const holds = await this.prisma.legalHold.findMany({
      where: { organizationId: user.organizationId, releasedAt: null },
    });
    const held = new Set(holds.map((item) => item.resourceId));
    const expired = await this.prisma.evidence.findMany({
      where: { organizationId: user.organizationId, deletedAt: { not: null } },
      select: { id: true },
    });
    const blocked = expired.filter((item) => held.has(item.id));
    const eligible = expired.filter((item) => !held.has(item.id));
    if (!dryRun) {
      for (const item of eligible) {
        await this.record({ organizationId: user.organizationId, resourceType: 'evidence', resourceId: item.id, action: 'PURGE', actorId: user.id });
      }
    }
    return { dryRun, held: blocked.map((item) => item.id), eligible: eligible.map((item) => item.id), capabilities: await this.storage.capabilities() };
  }

  capabilities() {
    return this.storage.capabilities();
  }
}
