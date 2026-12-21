import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { endOfLocalDay, startOfLocalDay } from '../common/dates';
import { validateUpload } from '../domain/file-validation';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { MalwareScanner } from '../malware/malware.scanner';
import { JobRunner } from '../jobs/job.runner';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuthUser } from '../auth/auth.types';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scanner: MalwareScanner,
    private readonly jobs: JobRunner,
    private readonly auditLog: AuditLogService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async list(organizationId: string, query: { page?: string; pageSize?: string; q?: string; from?: string; to?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      deletedAt: null,
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' as const } } : {}),
      ...(query.from || query.to
        ? {
            updatedAt: {
              ...(query.from ? { gte: startOfLocalDay(query.from) } : {}),
              ...(query.to ? { lte: endOfLocalDay(query.to) } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.document.findMany({
        where,
        include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.document.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async get(organizationId: string, id: string) {
    const document = await this.prisma.document.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: { versions: { orderBy: { version: 'desc' } }, evidence: { include: { evidence: true } } },
    });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }

  async upload(
    user: AuthUser,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    title: string | undefined,
    ip?: string,
  ) {
    const check = validateUpload({
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      maxBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 26214400),
    });
    if (!check.ok) throw new BadRequestException(check.reason);

    const scan = await this.scanner.scan(file.buffer);
    if (!scan.clean) throw new BadRequestException('File failed malware scanning');

    const documentId = randomUUID();
    const storageKey = `${user.organizationId}/${documentId}/v1/${file.originalname}`;
    await this.storage.put(storageKey, file.buffer, file.mimetype);
    const checksum = createHash('sha256').update(file.buffer).digest('hex');

    const document = await this.prisma.document.create({
      data: {
        id: documentId,
        organizationId: user.organizationId,
        title: title?.trim() || file.originalname,
        status: 'UPLOADED',
        versions: {
          create: {
            version: 1,
            fileName: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: file.size,
            storageKey,
            checksum,
            createdById: user.id,
          },
        },
      },
      include: { versions: true },
    });

    await this.jobs.enqueue(document.versions[0].id);
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'document.upload',
      resource: 'document',
      resourceId: document.id,
      ip,
      after: { title: document.title, fileName: file.originalname },
    });
    return this.get(user.organizationId, document.id);
  }

  async addVersion(
    user: AuthUser,
    documentId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    ip?: string,
  ) {
    const document = await this.get(user.organizationId, documentId);
    const check = validateUpload({
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      maxBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 26214400),
    });
    if (!check.ok) throw new BadRequestException(check.reason);
    const nextVersion = document.currentVersion + 1;
    const storageKey = `${user.organizationId}/${documentId}/v${nextVersion}/${file.originalname}`;
    await this.storage.put(storageKey, file.buffer, file.mimetype);
    const version = await this.prisma.documentVersion.create({
      data: {
        documentId,
        version: nextVersion,
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storageKey,
        checksum: createHash('sha256').update(file.buffer).digest('hex'),
        createdById: user.id,
      },
    });
    await this.prisma.document.update({
      where: { id: documentId },
      data: { currentVersion: nextVersion, status: 'UPLOADED' },
    });
    await this.jobs.enqueue(version.id);
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'document.version',
      resource: 'document',
      resourceId: documentId,
      ip,
      after: { version: nextVersion },
    });
    return this.get(user.organizationId, documentId);
  }

  async download(organizationId: string, documentId: string, versionNumber?: number) {
    const document = await this.get(organizationId, documentId);
    const version = versionNumber
      ? document.versions.find((item) => item.version === versionNumber)
      : document.versions[0];
    if (!version) throw new NotFoundException('Version not found');
    const buffer = await this.storage.get(version.storageKey);
    return { buffer, version };
  }
}
