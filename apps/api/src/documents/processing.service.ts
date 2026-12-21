import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { chunkText, extractText } from '../extraction/extract';
import { OCR_PROVIDER, OCRProvider } from '../ocr/ocr.provider';
import { EMBEDDING_PROVIDER, EmbeddingProvider } from '../ai/ai.provider';
import { SearchService } from '../search/search.service';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';

@Injectable()
export class ProcessingService {
  private readonly logger = new Logger(ProcessingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(OCR_PROVIDER) private readonly ocr: OCRProvider,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
  ) {}

  async processVersion(versionId: string, retryOnFailure = false) {
    const version = await this.prisma.documentVersion.findUnique({
      where: { id: versionId },
      include: { document: true },
    });
    if (!version) return;

    await this.prisma.documentVersion.update({
      where: { id: versionId },
      data: { status: 'PROCESSING' },
    });
    await this.prisma.document.updateMany({
      where: { id: version.documentId, currentVersion: version.version, deletedAt: null },
      data: { status: 'PROCESSING' },
    });

    try {
      const buffer = await this.storage.get(version.storageKey);
      const extracted = await extractText(buffer, version.mimeType, this.ocr);
      const chunks = chunkText(extracted.text);
      await this.prisma.documentChunk.deleteMany({ where: { versionId } });

      for (const [index, content] of chunks.entries()) {
        const chunk = await this.prisma.documentChunk.create({
          data: {
            versionId,
            chunkIndex: index,
            page: extracted.pageCount === 1 ? 1 : null,
            content,
          },
        });
        try {
          const vector = await this.embeddings.embed(content);
          const literal = `[${vector.join(',')}]`;
          await this.prisma.$executeRawUnsafe(
            `UPDATE "DocumentChunk" SET embedding = $1::vector WHERE id = $2::uuid`,
            literal,
            chunk.id,
          );
        } catch (error) {
          this.logger.warn(`Embedding skipped for chunk ${chunk.id}: ${String(error)}`);
        }
        await this.search.indexChunk({
          id: chunk.id,
          organizationId: version.document.organizationId,
          documentId: version.documentId,
          documentTitle: version.document.title,
          version: version.version,
          page: chunk.page,
          chunkIndex: index,
          content,
        });
      }

      await this.prisma.documentVersion.update({
        where: { id: versionId },
        data: {
          status: 'READY',
          extractedText: extracted.text,
          pageCount: extracted.pageCount,
          errorMessage: null,
        },
      });
      await this.prisma.document.updateMany({
        where: { id: version.documentId, currentVersion: version.version, deletedAt: null },
        data: { status: 'READY' },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Processing failed';
      await this.prisma.documentVersion.update({
        where: { id: versionId },
        data: { status: 'FAILED', errorMessage: message },
      });
      await this.prisma.document.updateMany({
        where: { id: version.documentId, currentVersion: version.version, deletedAt: null },
        data: { status: 'FAILED' },
      });
      if (retryOnFailure) throw error;
    }
  }

  async indexExistingChunks(organizationId?: string) {
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        content: string;
        page: number | null;
        chunkIndex: number;
        missingEmbedding: boolean;
        version: number;
        documentId: string;
        documentTitle: string;
        organizationId: string;
      }>
    >(
      `SELECT c.id, c.content, c.page, c."chunkIndex", (c.embedding IS NULL) as "missingEmbedding",
              v.version, d.id as "documentId", d.title as "documentTitle", d."organizationId"
       FROM "DocumentChunk" c
       JOIN "DocumentVersion" v ON v.id = c."versionId"
       JOIN "Document" d ON d.id = v."documentId"
       WHERE d."deletedAt" IS NULL
         AND ($1::uuid IS NULL OR d."organizationId" = $1::uuid)`,
      organizationId ?? null,
    );

    let indexed = 0;
    for (const row of rows) {
      if (row.missingEmbedding) {
        try {
          const vector = await this.embeddings.embed(row.content);
          const literal = `[${vector.join(',')}]`;
          await this.prisma.$executeRawUnsafe(
            `UPDATE "DocumentChunk" SET embedding = $1::vector WHERE id = $2::uuid`,
            literal,
            row.id,
          );
        } catch (error) {
          this.logger.warn(`Embedding skipped for chunk ${row.id}: ${String(error)}`);
        }
      }
      const saved = await this.search.indexChunk({
        id: row.id,
        organizationId: row.organizationId,
        documentId: row.documentId,
        documentTitle: row.documentTitle,
        version: row.version,
        page: row.page,
        chunkIndex: row.chunkIndex,
        content: row.content,
      });
      if (saved) indexed += 1;
    }
    return { indexed };
  }

  async reindexOrganization(organizationId: string) {
    const indexed = await this.indexExistingChunks(organizationId);
    const versions = await this.prisma.documentVersion.findMany({
      where: {
        document: { organizationId, deletedAt: null },
        chunks: { none: {} },
      },
    });
    for (const version of versions) {
      await this.processVersion(version.id);
    }
    return { processed: versions.length, indexed: indexed.indexed };
  }
}

export type JsonValue = Prisma.InputJsonValue;
