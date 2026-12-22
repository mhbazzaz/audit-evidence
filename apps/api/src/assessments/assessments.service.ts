import { filtersFor } from '../access/filters';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { deterministicScores, weightedMean, type DimensionScore } from '../domain/quality';

@Injectable()
export class AssessmentsService {
  constructor(private readonly prisma: PrismaService) {}

  rubrics(organizationId: string) {
    return this.prisma.qualityRubric.findMany({
      where: { organizationId },
      orderBy: [{ name: 'asc' }, { revision: 'desc' }],
    });
  }

  async history(user: AuthUser, evidenceId: string) {
    const { organizationId } = user;
    await this.requireEvidence(user, evidenceId);
    return this.prisma.evidenceAssessment.findMany({
      where: { organizationId, evidenceId },
      include: { rubric: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async assess(user: AuthUser, evidenceId: string, override?: { scores?: Record<string, DimensionScore>; reason?: string }) {
    const evidence = await this.prisma.evidence.findFirst({
      where: { id: evidenceId, ...(await filtersFor(this.prisma, user)).evidence },
      include: {
        documents: { include: { document: true } },
        controls: true,
        currentSubmission: true,
      },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    const rubric = await this.prisma.qualityRubric.findFirst({
      where: { organizationId: user.organizationId, active: true },
      orderBy: { revision: 'desc' },
    });
    if (!rubric) throw new NotFoundException('Quality rubric not found');
    const scores =
      override?.scores ??
      deterministicScores({
        hasDocuments: evidence.documents.length > 0,
        readyDocuments: evidence.documents.every((row) => row.document.status === 'READY'),
        mappedControls: evidence.controls.length,
        expired: Boolean(evidence.validUntil && evidence.validUntil < new Date()),
        pinned: evidence.currentSubmission?.integrity === 'PINNED',
      });
    if (override?.scores && !override.reason?.trim()) {
      throw new BadRequestException('An override reason is required');
    }
    const weights = rubric.weights as Record<string, number>;
    const result = weightedMean(weights, scores);
    return this.prisma.evidenceAssessment.create({
      data: {
        organizationId: user.organizationId,
        evidenceId,
        submissionId: evidence.currentSubmissionId,
        rubricId: rubric.id,
        assessorId: user.id,
        scores,
        weightedMean: result.mean,
        complete: result.complete,
        overrideReason: override?.reason?.trim(),
      },
      include: { rubric: true },
    });
  }

  private async requireEvidence(user: AuthUser, evidenceId: string) {
    const evidence = await this.prisma.evidence.findFirst({
      where: { id: evidenceId, ...(await filtersFor(this.prisma, user)).evidence },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
  }
}
