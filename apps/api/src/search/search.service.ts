import { Injectable, Logger } from '@nestjs/common';
import { Client } from '@elastic/elasticsearch';
import { PrismaService } from '../common/prisma.service';
import { RetrievedChunk } from '../domain/rag';

const INDEX = 'aem-chunks';

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly client = new Client({ node: process.env.ELASTICSEARCH_URL ?? 'http://localhost:9200' });

  constructor(private readonly prisma: PrismaService) {}

  async ensureIndex() {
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
    } catch (error) {
      this.logger.warn(`Elasticsearch index setup failed: ${String(error)}`);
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
      await this.ensureIndex();
      await this.client.index({
        index: INDEX,
        id: input.id,
        document: input,
        refresh: true,
      });
    } catch (error) {
      this.logger.warn(`Elasticsearch index failed: ${String(error)}`);
    }
  }

  async lexicalSearch(organizationId: string, query: string, limit = 8): Promise<RetrievedChunk[]> {
    let elastic: RetrievedChunk[];
    try {
      const result = await this.client.search({
        index: INDEX,
        size: limit,
        query: {
          bool: {
            filter: [{ term: { organizationId } }],
            must: [{ multi_match: { query, fields: ['content', 'documentTitle'] } }],
          },
        },
      });
      elastic = result.hits.hits.map((hit) => {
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
      return this.postgresSearch(organizationId, query, limit);
    }

    const postgres = await this.postgresSearch(organizationId, query, limit);
    const seen = new Set(elastic.map((chunk) => `${chunk.documentId}:${chunk.chunkIndex}`));
    for (const chunk of postgres) {
      const key = `${chunk.documentId}:${chunk.chunkIndex}`;
      if (!seen.has(key)) {
        elastic.push(chunk);
        seen.add(key);
      }
    }
    return elastic.slice(0, limit);
  }

  async postgresSearch(organizationId: string, query: string, limit = 8): Promise<RetrievedChunk[]> {
    const rows = await this.prisma.documentChunk.findMany({
      where: {
        content: { contains: query, mode: 'insensitive' },
        version: { document: { organizationId, deletedAt: null } },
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

  async semanticSearch(organizationId: string, embedding: number[], limit = 8): Promise<RetrievedChunk[]> {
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
       ORDER BY c.embedding <=> $1::vector
       LIMIT $3`,
      vector,
      organizationId,
      limit,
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
