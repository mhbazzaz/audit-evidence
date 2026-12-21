import { Injectable, Logger } from '@nestjs/common';
import { Client } from '@elastic/elasticsearch';
import { PrismaService } from '../common/prisma.service';
import { RetrievedChunk } from '../domain/rag';

const INDEX = 'aem-chunks';

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly client = new Client({ maxRetries: 0, requestTimeout: 2500, node: process.env.ELASTICSEARCH_URL ?? 'http://localhost:9200' });

  private indexReady = false;
  private retryAfter = 0;

  constructor(private readonly prisma: PrismaService) {}

  async ensureIndex() {
    if (this.indexReady) return true;
    if (Date.now() < this.retryAfter) return false;
    try {
      const exists = await this.client.indices.exists({ index: INDEX });
      if (!exists) {
        await this.client.indices.create({
          index: INDEX,
          mappings: {
            properties: {
              organizationId: { type: 'keyword' },
              documentId: { type: 'keyword' },
              documentTitle: { type: 'text' },
              version: { type: 'integer' },
              page: { type: 'integer' },
              chunkIndex: { type: 'integer' },
              content: { type: 'text' },
            },
          },
        });
      }
      this.indexReady = true;
      return true;
    } catch (error) {
      this.logger.warn(`Elasticsearch index setup failed: ${String(error)}`);
      this.retryAfter = Date.now() + 10000;
      return false;
    }
  }

  async indexChunk(input: {
    id: string;
    organizationId: string;
    documentId: string;
    documentTitle: string;
    version: number;
    page: number | null;
    chunkIndex: number;
    content: string;
  }) {
    try {
      if (!(await this.ensureIndex())) return false;
      await this.client.index({
        index: INDEX,
        id: input.id,
        document: input,
        refresh: false,
      });
      return true;
    } catch (error) {
      this.indexReady = false;
      this.logger.warn(`Elasticsearch index failed: ${String(error)}`);
      return false;
    }
  }

  async lexicalSearch(
    organizationId: string,
    query: string,
    limit = 8,
    documentIds?: string[],
    versionIds?: string[],
  ): Promise<RetrievedChunk[]> {
    let elastic: RetrievedChunk[];
    try {
      const result = await this.client.search({
        index: INDEX,
        size: limit,
        query: {
          bool: {
            filter: [{ term: { organizationId } }, ...(documentIds ? [{ terms: { documentId: documentIds } }] : [])],
            must: [{ multi_match: { query, fields: ['content', 'documentTitle'] } }],
          },
        },
      });
      // Ignore stale Elasticsearch entries after reprocessing or soft deletion.
      const current = await this.prisma.documentChunk.findMany({
        where: {
          id: { in: result.hits.hits.map(hit => hit._id).filter((id): id is string => !!id) },
          version: {
            id: versionIds ? { in: versionIds } : undefined,
            document: { organizationId, deletedAt: null, id: documentIds ? { in: documentIds } : undefined },
          },
        },
        select: { id: true },
      });
      const ids = new Set(current.map(row => row.id));
      elastic = result.hits.hits.filter(hit => hit._id && ids.has(hit._id)).map((hit) => {
        const source = hit._source as RetrievedChunk & { organizationId: string };
        return {
          documentId: source.documentId,
          documentTitle: source.documentTitle,
          version: source.version,
          page: source.page ?? null,
          chunkIndex: source.chunkIndex,
          content: source.content,
          score: hit._score ?? 0,
        };
      });
    } catch (error) {
      this.logger.warn(`Elasticsearch search failed, falling back to PostgreSQL: ${String(error)}`);
      return this.postgresSearch(organizationId, query, limit, documentIds, versionIds);
    }

    const postgres = await this.postgresSearch(organizationId, query, limit, documentIds, versionIds);
    const seen = new Set(elastic.map((chunk) => `${chunk.documentId}:${chunk.version}:${chunk.chunkIndex}`));
    for (const chunk of postgres) {
      const key = `${chunk.documentId}:${chunk.version}:${chunk.chunkIndex}`;
      if (!seen.has(key)) {
        elastic.push(chunk);
        seen.add(key);
      }
    }
    return elastic.slice(0, limit);
  }

  async postgresSearch(
    organizationId: string,
    query: string,
    limit = 8,
    documentIds?: string[],
    versionIds?: string[],
  ): Promise<RetrievedChunk[]> {
    const rows = await this.prisma.documentChunk.findMany({
      where: {
        content: { contains: query, mode: 'insensitive' },
        version: {
          id: versionIds ? { in: versionIds } : undefined,
          document: { organizationId, deletedAt: null, id: documentIds ? { in: documentIds } : undefined },
        },
      },
      include: { version: { include: { document: true } } },
      take: limit,
    });
    return rows.map((row) => ({
      documentId: row.version.documentId,
      documentTitle: row.version.document.title,
      version: row.version.version,
      page: row.page,
      chunkIndex: row.chunkIndex,
      content: row.content,
      score: 1,
    }));
  }

  async semanticSearch(
    organizationId: string,
    embedding: number[],
    limit = 8,
    documentIds?: string[],
    versionIds?: string[],
  ): Promise<RetrievedChunk[]> {
    const vector = `[${embedding.join(',')}]`;
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        documentId: string;
        documentTitle: string;
        version: number;
        page: number | null;
        chunkIndex: number;
        content: string;
        score: number;
      }>
    >(
      `SELECT d.id as "documentId", d.title as "documentTitle", v.version, c.page, c."chunkIndex", c.content,
              1 - (c.embedding <=> $1::vector) as score
       FROM "DocumentChunk" c
       JOIN "DocumentVersion" v ON v.id = c."versionId"
       JOIN "Document" d ON d.id = v."documentId"
       WHERE d."organizationId" = $2::uuid AND d."deletedAt" IS NULL AND c.embedding IS NOT NULL
         AND ($4::uuid[] IS NULL OR d.id = ANY($4::uuid[]))
         AND ($5::uuid[] IS NULL OR v.id = ANY($5::uuid[]))
       ORDER BY c.embedding <=> $1::vector
       LIMIT $3`,
      vector,
      organizationId,
      limit,
      documentIds ?? null,
      versionIds ?? null,
    );
    return rows;
  }

  async ping() {
    try {
      return (await this.client.ping()) === true;
    } catch {
      return false;
    }
  }
}
