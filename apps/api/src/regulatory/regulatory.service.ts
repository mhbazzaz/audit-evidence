import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class RegulatoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  list(organizationId: string) {
    return this.prisma.regulatoryRevision.findMany({
      where: { organizationId },
      include: { source: true, obligations: true, tasks: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async importCircular(
    user: AuthUser,
    body: {
      sourceCode: string;
      sourceName: string;
      jurisdiction: string;
      title: string;
      language: string;
      publishedAt: string;
      effectiveAt: string;
      obligations: Array<{ code: string; text: string; ownerId?: string }>;
    },
  ) {
    if (!body.sourceCode?.trim() || !body.title?.trim() || !body.obligations?.length) {
      throw new BadRequestException('Source, title and obligations are required');
    }
    const digest = createHash('sha256').update(JSON.stringify(body.obligations)).digest('hex');
    const source = await this.prisma.regulatorySource.upsert({
      where: { organizationId_code: { organizationId: user.organizationId, code: body.sourceCode.trim() } },
      update: { name: body.sourceName, jurisdiction: body.jurisdiction },
      create: {
        organizationId: user.organizationId,
        code: body.sourceCode.trim(),
        name: body.sourceName,
        jurisdiction: body.jurisdiction,
      },
    });
    const existing = await this.prisma.regulatoryRevision.findUnique({
      where: { organizationId_sourceId_digest: { organizationId: user.organizationId, sourceId: source.id, digest } },
      include: { obligations: true, tasks: true, source: true },
    });
    if (existing) return existing;
    return this.prisma.regulatoryRevision.create({
      data: {
        organizationId: user.organizationId,
        sourceId: source.id,
        title: body.title.trim(),
        digest,
        language: body.language || 'en',
        publishedAt: new Date(body.publishedAt),
        effectiveAt: new Date(body.effectiveAt),
        obligations: {
          create: body.obligations.map((item) => ({ code: item.code, text: item.text, ownerId: item.ownerId ?? user.id })),
        },
      },
      include: { source: true, obligations: true, tasks: true },
    });
  }

  async currentObligations(organizationId: string, asOf = new Date()) {
    const revisions = await this.prisma.regulatoryRevision.findMany({
      where: { organizationId, status: 'APPROVED', effectiveAt: { lte: asOf } },
      distinct: ['sourceId'],
      orderBy: [{ effectiveAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    return this.prisma.obligation.findMany({
      where: { revisionId: { in: revisions.map(row => row.id) }, superseded: false },
      include: { revision: true },
    });
  }

  async approve(user: AuthUser, id: string) {
    const revision = await this.prisma.regulatoryRevision.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { obligations: true },
    });
    if (!revision) throw new NotFoundException('Regulatory revision not found');
    await this.prisma.$transaction(async tx => {
      const updated = await tx.regulatoryRevision.updateMany({
        where: { id, status: { not: 'APPROVED' } }, data: { status: 'APPROVED' },
      });
      if (!updated.count) return;
      for (const obligation of revision.obligations) {
        const ownerId = obligation.ownerId ?? user.id;
        await tx.user.findFirstOrThrow({ where: { id: ownerId, organizationId: user.organizationId } });
        await tx.regulatoryTask.create({ data: { organizationId: user.organizationId, revisionId: id, obligationId: obligation.id, ownerId } });
        await tx.notification.create({ data: {
          organizationId: user.organizationId, userId: ownerId, title: 'Regulatory obligation assigned',
          body: obligation.code, href: '/regulatory',
        } });
      }
    });
    return this.prisma.regulatoryRevision.findFirst({ where: { id }, include: { source: true, obligations: true, tasks: true } });
  }
}
