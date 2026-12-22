import { filtersFor } from '../access/filters';
import { Injectable, NotFoundException } from '@nestjs/common';
import JSZip from 'jszip';
import { PrismaService } from '../common/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { AuthUser } from '../auth/auth.types';
import type { Locale } from '../common/locale';
import { simpleDocx, simplePdf } from '../domain/pdf';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async persona(
    user: AuthUser,
    persona: string,
    range: { from?: string; to?: string } | undefined,
    locale: Locale,
  ) {
    const dashboard = await this.compliance.dashboard(user.organizationId, range, locale, user);
    const filters = await filtersFor(this.prisma, user);
    const overdueRequests = await this.prisma.auditRequest.count({
      where: {
        ...filters.request,
        dueDate: { lt: new Date() },
        status: { notIn: ['ACCEPTED'] },
      },
    });
    const assessments = await this.prisma.evidenceAssessment.findMany({
      where: { organizationId: user.organizationId, evidence: filters.evidence, rubric: { active: true } },
      orderBy: { createdAt: 'desc' },
      distinct: ["evidenceId"],
    });
    const complete = assessments.filter(row => row.complete && row.weightedMean !== null);
    const qualityMean = complete.length
      ? complete.reduce((sum, item) => sum + (item.weightedMean ?? 0), 0) / complete.length
      : null;
    return {
      persona, locale,
      focus: persona.toLowerCase() === 'ceo' ? ['readiness', 'openFindings']
        : persona.toLowerCase() === 'ciso' ? ['openFindings', 'qualityMean']
        : ['overdueRequests', 'pendingReviews'],
      asOf: new Date().toISOString(),
      calculationRev: 1,
      readiness: {
        covered: dashboard.covered,
        applicable: dashboard.applicable,
        value: dashboard.applicable ? dashboard.covered / dashboard.applicable : null,
        display: dashboard.readinessPercent,
      },
      overdueRequests,
      qualityMean,
      openFindings: dashboard.openFindings,
      pendingReviews: dashboard.pendingReviews,
      dashboard,
    };
  }

  async snapshot(user: AuthUser, persona: string, range: { from?: string; to?: string } | undefined, locale: Locale) {
    const payload = await this.persona(user, persona, range, locale);
    return this.prisma.reportSnapshot.create({
      data: {
        organizationId: user.organizationId,
        persona,
        filters: range ?? {},
        payload,
        createdById: user.id,
      },
    });
  }

  async exportCsv(user: AuthUser, snapshotId: string) {
    const snapshot = await this.prisma.reportSnapshot.findFirst({
      where: { id: snapshotId, organizationId: user.organizationId, createdById: user.id },
    });
    if (!snapshot) throw new NotFoundException('Report snapshot not found');
    const payload = snapshot.payload as { readiness?: { covered: number; applicable: number; display: number | null } };
    const rows = [
      ['metric', 'value'],
      ['covered', String(payload.readiness?.covered ?? '')],
      ['applicable', String(payload.readiness?.applicable ?? '')],
      ['readiness', payload.readiness?.display == null ? 'N/A' : String(payload.readiness.display)],
    ];
    return rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
  }

  private report(payload: unknown) {
    const data = payload as Awaited<ReturnType<ReportsService['persona']>>;
    const fa = data.locale === 'fa';
    const title = fa ? 'گزارش آمادگی ممیزی' : 'Audit readiness report';
    const lines = [
      [fa ? 'کنترل‌های پوشش داده شده' : 'Covered', data.readiness.covered],
      [fa ? 'کنترل‌های قابل اعمال' : 'Applicable', data.readiness.applicable],
      [fa ? 'درصد آمادگی' : 'Readiness (%)', data.readiness.display],
      [fa ? 'یافته‌های باز' : 'Open findings', data.openFindings],
    ];
    if (data.persona === 'ciso') lines.push([fa ? 'کیفیت شواهد' : 'Evidence quality', data.qualityMean]);
    if (data.persona === 'audit-manager') lines.push(
      [fa ? 'درخواست‌های معوق' : 'Overdue requests', data.overdueRequests],
      [fa ? 'در انتظار بررسی' : 'Pending reviews', data.pendingReviews],
    );
    return { title, lines: lines.map(([label, value]) => label + '\t' + (value ?? 'N/A')) };
  }

  async exportPdf(user: AuthUser, snapshotId: string) {
    const snapshot = await this.requireSnapshot(user, snapshotId);
    const { title, lines } = this.report(snapshot.payload);
    return simplePdf(title, lines);
  }

  async exportDocx(user: AuthUser, snapshotId: string) {
    const snapshot = await this.requireSnapshot(user, snapshotId);
    const { title, lines } = this.report(snapshot.payload);
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.folder('_rels')?.file('.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.folder('word')?.file(
      'document.xml',
      simpleDocx(title, lines),
    );
    return zip.generateAsync({ type: 'nodebuffer' });
  }

  private async requireSnapshot(user: AuthUser, snapshotId: string) {
    const snapshot = await this.prisma.reportSnapshot.findFirst({
      where: { id: snapshotId, organizationId: user.organizationId, createdById: user.id },
    });
    if (!snapshot) throw new NotFoundException('Report snapshot not found');
    return snapshot;
  }
}
