import { filtersFor } from '../access/filters';
import { AuthUser } from "../auth/auth.types";
import { isApprovedAndCurrent } from '../domain/compliance';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import {
  answerLooksGrounded,
  buildGroundedPrompt,
  citationsFromChunks,
  groundedFallbackAnswer,
  insufficientEvidenceAnswer,
  looksLikeRefusal,
  modelUnavailableAnswer,
  rankHybrid,
} from '../domain/rag';
import type { Locale } from '../common/locale';
import { SearchService } from '../search/search.service';
import { AI_PROVIDER, AIProvider, EMBEDDING_PROVIDER, EmbeddingProvider } from './ai.provider';

@Injectable()
export class RagService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchService,
    @Inject(AI_PROVIDER) private readonly ai: AIProvider,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
  ) {}

  async ask(organizationId: string, question: string, controlId?: string, locale: Locale = 'en', user?: AuthUser) {
    const filters = user ? await filtersFor(this.prisma, user) : undefined;
    let documentIds: string[] | undefined;
    let versionIds: string[] | undefined;
    {
      const now = new Date();
      const linked = await this.prisma.evidence.findMany({
        where: {
          organizationId,
          deletedAt: null,
          currentSubmissionId: { not: null },
          status: "APPROVED",
          AND: [filters?.evidence ?? {}, { OR: [{ validUntil: null }, { validUntil: { gte: now } }] }, { OR: [{ validFrom: null }, { validFrom: { lte: now } }] }],
          ...(controlId && { controls: { some: { controlId } } }),
        },
        select: { currentSubmissionId: true },
      });
      const submissionIds = linked.map((row) => row.currentSubmissionId).filter((id): id is string => Boolean(id));
      const pinned = submissionIds.length
        ? await this.prisma.evidenceSubmissionDocument.findMany({
            where: { submissionId: { in: submissionIds }, submission: { organizationId }, document: filters?.document },
            select: { documentId: true, documentVersionId: true },
          })
        : [];
      documentIds = [...new Set(pinned.map((row) => row.documentId))];
      versionIds = [...new Set(pinned.map((row) => row.documentVersionId))];
      if (!documentIds.length || !versionIds.length) return insufficientEvidenceAnswer(question, locale);
    }
    const lexical = await this.search.lexicalSearch(organizationId, question, 8, documentIds, versionIds);
    let semantic: typeof lexical;
    try {
      const vector = await this.embeddings.embed(question);
      semantic = await this.search.semanticSearch(organizationId, vector, 8, documentIds, versionIds);
    } catch {
      semantic = [];
    }
    const allowed = documentIds && new Set(documentIds);
    let chunks = rankHybrid(lexical, semantic, 8).filter((chunk) => !allowed || allowed.has(chunk.documentId));
    if (versionIds?.length) {
      const versions = await this.prisma.documentVersion.findMany({
        where: { id: { in: versionIds }, document: { organizationId, deletedAt: null } },
        select: { documentId: true, version: true },
      });
      const allowedVersions = new Set(versions.map((row) => `${row.documentId}:${row.version}`));
      chunks = chunks.filter((chunk) => allowedVersions.has(`${chunk.documentId}:${chunk.version}`));
    }

    if (chunks.length === 0) {
      return insufficientEvidenceAnswer(question, locale);
    }

    const citations = citationsFromChunks(chunks);
    try {
      const answer = await this.ai.complete(buildGroundedPrompt(question, chunks, locale));
      if (!answer || looksLikeRefusal(answer) || !answerLooksGrounded(answer, citations)) {
        return {
          answer: groundedFallbackAnswer(citations, locale),
          citations,
          sufficient: true,
        };
      }
      return { answer, citations, sufficient: true };
    } catch {
      return {
        answer: modelUnavailableAnswer(locale),
        citations,
        sufficient: true,
        modelAvailable: false,
      };
    }
  }

  async analyzeControl(organizationId: string, controlId: string, locale: Locale = 'en', user?: AuthUser) {
    const filters = user ? await filtersFor(this.prisma, user) : undefined;
    const control = await this.prisma.control.findFirst({
      where: { id: controlId, organizationId },
      include: {
        evidence: { where: { evidence: filters?.evidence }, include: { evidence: true } },
        requirements: { include: { requirement: true } },
      },
    });
    if (!control) return null;
    const now = new Date();
    const approved = control.evidence.filter(({ evidence }) =>
      !evidence.deletedAt && evidence.organizationId === organizationId &&
      isApprovedAndCurrent(evidence.status, evidence.validUntil, now, evidence.validFrom),
    );
    const question =
      locale === 'fa'
        ? `کنترل ${control.code} ${control.title} را تحلیل کن. کدام شواهد تأیید شده و چه چیزی کم است؟`
        : `Analyze control ${control.code} ${control.title}. What evidence is approved and what is missing?`;
    const rag = await this.ask(organizationId, question, controlId, locale, user);
    return {
      control: { id: control.id, code: control.code, title: control.title },
      approvedEvidence: approved.map((item) => ({
        id: item.evidence.id,
        title: item.evidence.title,
        status: item.evidence.status,
      })),
      analysis: rag,
      advisory: true,
    };
  }
}
