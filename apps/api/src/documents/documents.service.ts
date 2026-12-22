import { filtersFor } from '../access/filters';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { endOfLocalDay, startOfLocalDay } from '../common/dates';
import { validateUpload, uploadLimit } from '../domain/file-validation';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { MalwareScanner } from '../malware/malware.scanner';
import { JobRunner } from '../jobs/job.runner';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuthUser } from '../auth/auth.types';
import { ScopeService } from '../access/scope.service';

type Upload = { originalname: string; mimetype: string; size: number; buffer: Buffer };

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scanner: MalwareScanner,
    private readonly jobs: JobRunner,
    private readonly auditLog: AuditLogService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly scope?: ScopeService,
  ) {}

  async list(
    organizationId: string,
    query: { page?: string; pageSize?: string; q?: string; from?: string; to?: string },
    user?: AuthUser,
  ) {
    const { page, pageSize, skip, take } = parsePage(query);
    const scoped = user && this.scope ? this.scope.documentWhere(await this.scope.resolve(user)) : { organizationId };
    const where = {
      ...scoped,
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

  async get(organizationId: string, id: string, user?: AuthUser) {
    const scoped = user && this.scope ? this.scope.documentWhere(await this.scope.resolve(user)) : { organizationId };
    const document = await this.prisma.document.findFirst({
      where: { id, deletedAt: null, ...scoped },
      include: { versions: { orderBy: { version: 'desc' } }, evidence: { include: { evidence: true } }, classification: true },
    });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }

  private async validateFile(file: Upload) {
    if (!file?.buffer) throw new BadRequestException('File is required');
    const check = validateUpload({
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      maxBytes: uploadLimit(),
    });
    if (!check.ok) throw new BadRequestException(check.reason);

    const scan = await this.scanner.scan(file.buffer);
    if (!scan.clean) throw new BadRequestException('File failed malware scanning');
  }

  async upload(
    user: AuthUser,
    file: Upload,
    title: string | undefined,
    ip?: string,
  ) {
    await this.validateFile(file);
    const documentId = randomUUID();
    const storageKey = `${user.organizationId}/${documentId}/v1/${file.originalname}`;
    await this.storage.put(storageKey, file.buffer, file.mimetype);
    const checksum = createHash('sha256').update(file.buffer).digest('hex');

    const unitId = this.scope ? await this.scope.defaultUnitId(user) : user.primaryUnitId ?? null;
    const document = await this.prisma.document.create({
      data: {
        id: documentId,
        organizationId: user.organizationId,
        title: title?.trim() || file.originalname,
        status: 'UPLOADED',
        unitId,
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
    return this.get(user.organizationId, document.id, user);
  }

  async addVersion(
    user: AuthUser,
    documentId: string,
    file: Upload,
    ip?: string,
  ) {
    const document = await this.get(user.organizationId, documentId, user);
    await this.validateFile(file);
    const nextVersion = document.currentVersion + 1;
    const storageKey = `${user.organizationId}/${documentId}/v${nextVersion}/${randomUUID()}/${file.originalname}`;
    await this.storage.put(storageKey, file.buffer, file.mimetype);
    const version = await this.prisma.$transaction(async tx => {
      const updated = await tx.document.updateMany({
        where: { id: documentId, organizationId: user.organizationId, deletedAt: null, currentVersion: document.currentVersion },
        data: { currentVersion: nextVersion, status: 'UPLOADED' },
      });
      if (!updated.count) throw new ConflictException('Document changed. Reload and retry.');
      return tx.documentVersion.create({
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
    }).catch(async error => {
      if (error instanceof ConflictException) await this.storage.remove(storageKey);
      throw error;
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
    return this.get(user.organizationId, documentId, user);
  }

  async download(organizationId: string, documentId: string, versionNumber?: number, user?: AuthUser) {
    const document = await this.get(organizationId, documentId, user);
    if (versionNumber !== undefined && (!Number.isSafeInteger(versionNumber) || versionNumber < 1)) {
      throw new BadRequestException('Invalid version number');
    }
    const version = versionNumber
      ? document.versions.find((item) => item.version === versionNumber)
      : document.versions[0];
    if (!version) throw new NotFoundException('Version not found');
    // The demo seed stores its plain text in Postgres without writing a storage object.
    const buffer = version.checksum === 'seed' && version.mimeType === 'text/plain' && version.extractedText !== null
      ? Buffer.from(version.extractedText, 'utf8')
      : await this.storage.get(version.storageKey);
    return { buffer, version };
  }

  async downloadVersion(organizationId: string, versionId: string, user?: AuthUser) {
    const version = await this.prisma.documentVersion.findFirst({
      where: { id: versionId, document: user ? (await filtersFor(this.prisma, user)).document : { organizationId, deletedAt: null } },
    });
    if (!version) throw new NotFoundException('Version not found');
    const buffer = version.checksum === 'seed' && version.mimeType === 'text/plain' && version.extractedText !== null
      ? Buffer.from(version.extractedText, 'utf8')
      : await this.storage.get(version.storageKey);
    return { buffer, version };
  }
}
