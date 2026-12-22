import { filtersFor } from '../access/filters';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { AI_PROVIDER, AIProvider } from './ai.provider';
import { RagService } from './rag.service';
import type { Locale } from '../common/locale';
import { AssessmentsService } from '../assessments/assessments.service';

@Injectable()
export class GapService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rag: RagService,
    private readonly assessments: AssessmentsService,
    @Inject(AI_PROVIDER) private readonly ai: AIProvider,
  ) {}

  async suggestAssessment(user: AuthUser, evidenceId: string) {
    const history = await this.assessments.history(user, evidenceId);
    const latest = history[0];
    let model: string | null = process.env.OLLAMA_CHAT_MODEL ?? 'llama3.2:3b';
    let narrative = latest
      ? `Latest deterministic score is ${latest.weightedMean ?? 'incomplete'}.`
      : 'No deterministic assessment exists yet.';
    try {
      if (await this.ai.ping()) {
        narrative = await this.ai.complete(`Suggest a quality note for this evidence assessment. Do not invent scores. ${narrative}`);
      } else {
        model = null;
      }
    } catch {
      model = null;
    }
    return this.prisma.aiSuggestion.create({
      data: {
        organizationId: user.organizationId,
        kind: 'ASSESSMENT',
        targetId: evidenceId,
        payload: { narrative, latestAssessmentId: latest?.id ?? null, advisory: true },
        model,
      },
    });
  }

  async decideSuggestion(user: AuthUser, id: string, accept: boolean) {
    const suggestion = await this.prisma.aiSuggestion.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!suggestion) throw new NotFoundException('Suggestion not found');
    if (suggestion.status !== 'PENDING') throw new BadRequestException('Suggestion already decided');
    const updated = await this.prisma.aiSuggestion.update({
      where: { id },
      data: { status: accept ? 'ACCEPTED' : 'REJECTED', decidedById: user.id, decidedAt: new Date() },
    });
    if (accept && suggestion.kind === 'ASSESSMENT') {
      await this.assessments.assess(user, suggestion.targetId);
    }
    return updated;
  }

  async analyze(user: AuthUser, locale: Locale, question?: string) {
    const filters = await filtersFor(this.prisma, user);
    const now = new Date();
    const [controls, requests, expired] = await Promise.all([
      this.prisma.control.findMany({
        where: { organizationId: user.organizationId, status: 'ACTIVE' },
        include: { evidence: { where: { evidence: filters.evidence }, include: { evidence: true } } },
      }),
      this.prisma.auditRequest.findMany({
        where: { ...filters.request, dueDate: { lt: now }, status: { not: 'ACCEPTED' } },
        take: 50,
      }),
      this.prisma.evidence.findMany({
        where: { ...filters.evidence, validUntil: { lt: now } },
        take: 50,
      }),
    ]);
    const findings = [
      ...controls
        .filter((control) => !control.evidence.some((row) => row.evidence.status === 'APPROVED' && (!row.evidence.validFrom || row.evidence.validFrom <= now) && (!row.evidence.validUntil || row.evidence.validUntil >= now)))
        .map((control) => ({ type: 'UNSUPPORTED_REQUIREMENT', controlId: control.id, code: control.code, title: control.title })),
      ...requests.map((item) => ({ type: 'OVERDUE_REVIEW', requestId: item.id, title: item.evidenceNeeded })),
      ...expired.map((item) => ({ type: 'INSUFFICIENT_EVIDENCE', evidenceId: item.id, title: item.title })),
    ];
    const rag = question ? await this.rag.ask(user.organizationId, question, undefined, locale, user) : { citations: [], sufficient: findings.length === 0, answer: '' };
    const citations = (rag.citations ?? []).filter((citation) => citation.documentId && citation.excerpt);
    const modelAvailable = await this.ai.ping().catch(() => false);
    return this.prisma.gapAnalysis.create({
      data: {
        organizationId: user.organizationId,
        locale,
        findings: findings as unknown as Prisma.InputJsonValue,
        citations: citations as unknown as Prisma.InputJsonValue,
        modelAvailable,
        createdById: user.id,
      },
    });
  }

  list(user: AuthUser) {
    return this.prisma.gapAnalysis.findMany({ where: { organizationId: user.organizationId, createdById: user.id }, orderBy: { createdAt: 'desc' }, take: 20 });
  }

  async decide(user: AuthUser, id: string, accept: boolean) {
    const row = await this.prisma.gapAnalysis.findFirst({ where: { id, organizationId: user.organizationId, createdById: user.id } });
    if (!row) throw new NotFoundException('Gap analysis not found');
    return this.prisma.gapAnalysis.update({
      where: { id },
      data: { status: accept ? 'ACCEPTED' : 'REJECTED' },
    });
  }
}
