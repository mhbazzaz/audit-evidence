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

  async ask(organizationId: string, question: string, controlId?: string, locale: Locale = 'en') {
    let documentIds: string[] | undefined;
    if (controlId) {
      const documents = await this.prisma.document.findMany({
        where: {
          organizationId,
          deletedAt: null,
          evidence: { some: { evidence: {
            organizationId, deletedAt: null, controls: { some: { controlId } },
          } } },
        },
        select: { id: true },
      });
      documentIds = documents.map(doc => doc.id);
      if (!documentIds.length) return insufficientEvidenceAnswer(question, locale);
    }
    const lexical = await this.search.lexicalSearch(organizationId, question, 8, documentIds);
    let semantic: typeof lexical;
    try {
      const vector = await this.embeddings.embed(question);
      semantic = await this.search.semanticSearch(organizationId, vector, 8, documentIds);
    } catch {
      semantic = [];
    }
    const allowed = documentIds && new Set(documentIds);
    const chunks = rankHybrid(lexical, semantic, 8).filter(chunk => !allowed || allowed.has(chunk.documentId));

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

  async analyzeControl(organizationId: string, controlId: string, locale: Locale = 'en') {
    const control = await this.prisma.control.findFirst({
      where: { id: controlId, organizationId },
      include: {
        evidence: { include: { evidence: true } },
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
    const rag = await this.ask(organizationId, question, controlId, locale);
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
