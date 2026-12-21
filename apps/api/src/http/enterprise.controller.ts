import { Body, Controller, Get, Headers, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import { Public, RequirePermissions } from '../auth/permissions.decorator';
import { AuthUser } from '../auth/auth.types';
import { IntegrityService } from '../integrity/integrity.service';
import { GapService } from '../ai/gap.service';
import { RegulatoryService } from '../regulatory/regulatory.service';
import { VendorsService } from '../vendors/vendors.service';
import { BenchmarksService } from '../benchmarks/benchmarks.service';
import { OpsService } from '../ops/ops.service';
import { ReportsService } from '../reports/reports.service';
import { localeFromRequest, type Locale } from '../common/locale';

@ApiBearerAuth()
@ApiTags('enterprise')
@Controller()
export class EnterpriseController {
  constructor(
    private readonly integrity: IntegrityService,
    private readonly gaps: GapService,
    private readonly regulatory: RegulatoryService,
    private readonly vendors: VendorsService,
    private readonly benchmarks: BenchmarksService,
    private readonly ops: OpsService,
    private readonly reports: ReportsService,
  ) {}

  @Get('integrity/ledger')
  @RequirePermissions('integrity.read')
  ledger(@CurrentUser() user: AuthUser, @Query('resourceId') resourceId?: string) {
    return this.integrity.ledger(user.organizationId, resourceId);
  }

  @Get('integrity/holds')
  @RequirePermissions('integrity.read')
  holds(@CurrentUser() user: AuthUser) {
    return this.integrity.holds(user.organizationId);
  }

  @Post('integrity/holds')
  @RequirePermissions('integrity.manage')
  placeHold(@CurrentUser() user: AuthUser, @Body() body: { resourceType: string; resourceId: string; reason: string }) {
    return this.integrity.placeHold(user, body);
  }

  @Post('integrity/holds/:id/release')
  @RequirePermissions('integrity.manage')
  releaseHold(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { reason: string }) {
    return this.integrity.releaseHold(user, id, body.reason);
  }

  @Post('integrity/exports')
  @RequirePermissions('integrity.manage')
  exportEvidence(@CurrentUser() user: AuthUser, @Body() body: { evidenceId: string }) {
    return this.integrity.exportEvidence(user, body.evidenceId);
  }

  @Get('integrity/exports/:id/verify')
  @RequirePermissions('integrity.read')
  verifyExport(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query('bytesDigest') bytesDigest?: string) {
    return this.integrity.verify(user.organizationId, id, bytesDigest);
  }

  @Post('integrity/verify-offline')
  @RequirePermissions('integrity.read')
  verifyOffline(@Body() body: { manifest: unknown; digest: string; signature?: string; publicPem?: string; bytesDigest?: string }) {
    return this.integrity.verifyOffline(body);
  }

  @Post('integrity/purge')
  @RequirePermissions('integrity.manage')
  purge(@CurrentUser() user: AuthUser, @Body() body: { dryRun?: boolean }) {
    return this.integrity.purge(user, body.dryRun !== false);
  }

  @Get('integrity/capabilities')
  @RequirePermissions('integrity.read')
  capabilities() {
    return this.integrity.capabilities();
  }

  @Post('evidence/:id/assessments/suggest')
  @RequirePermissions('ai.use')
  suggest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.gaps.suggestAssessment(user, id);
  }

  @Post('ai/suggestions/:id/accept')
  @RequirePermissions('evidence.approve')
  acceptSuggestion(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.gaps.decideSuggestion(user, id, true);
  }

  @Post('ai/suggestions/:id/reject')
  @RequirePermissions('evidence.approve')
  rejectSuggestion(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.gaps.decideSuggestion(user, id, false);
  }

  @Get('ai/gap-analyses')
  @RequirePermissions('ai.use')
  gapList(@CurrentUser() user: AuthUser) {
    return this.gaps.list(user.organizationId);
  }

  @Post('ai/gap-analyses')
  @RequirePermissions('ai.use')
  gapAnalyze(@CurrentUser() user: AuthUser, @Body() body: { question?: string }, @Req() req: { locale?: Locale }) {
    return this.gaps.analyze(user, localeFromRequest(req), body.question);
  }

  @Post('ai/gap-analyses/:id/accept')
  @RequirePermissions('ai.use')
  acceptGap(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.gaps.decide(user, id, true);
  }

  @Post('ai/gap-analyses/:id/reject')
  @RequirePermissions('ai.use')
  rejectGap(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.gaps.decide(user, id, false);
  }

  @Get('regulatory-changes')
  @RequirePermissions('regulatory.read')
  regulatoryList(@CurrentUser() user: AuthUser) {
    return this.regulatory.list(user.organizationId);
  }

  @Get('regulatory-changes/current')
  @RequirePermissions('regulatory.read')
  currentObligations(@CurrentUser() user: AuthUser) {
    return this.regulatory.currentObligations(user.organizationId);
  }

  @Post('regulatory-changes/import')
  @RequirePermissions('regulatory.manage')
  importCircular(@CurrentUser() user: AuthUser, @Body() body: Parameters<RegulatoryService['importCircular']>[1]) {
    return this.regulatory.importCircular(user, body);
  }

  @Post('regulatory-changes/:id/approve')
  @RequirePermissions('regulatory.manage')
  approveChange(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.regulatory.approve(user, id);
  }

  @Get('vendors')
  @RequirePermissions('vendor.read')
  vendorList(@CurrentUser() user: AuthUser) {
    return this.vendors.list(user.organizationId);
  }

  @Post('vendors')
  @RequirePermissions('vendor.manage')
  createVendor(@CurrentUser() user: AuthUser, @Body() body: { code: string; name: string; criticality: string; certificateExpiresAt?: string }) {
    return this.vendors.create(user, body);
  }

  @Post('vendors/:id/records')
  @RequirePermissions('vendor.manage')
  vendorRecord(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { kind: string; title: string; body: string; internalOnly?: boolean }) {
    return this.vendors.addRecord(user, id, body);
  }

  @Post('vendors/:id/invitations')
  @RequirePermissions('vendor.manage')
  invite(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { expiresAt: string }) {
    return this.vendors.invite(user, id, body.expiresAt);
  }

  @Post('vendors/:id/offboard')
  @RequirePermissions('vendor.manage')
  offboard(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.vendors.offboard(user, id);
  }

  @Public()
  @Get('supplier/portal')
  supplierPortal(@Headers('x-supplier-token') token: string) {
    return this.vendors.portal(token);
  }

  @Public()
  @Post('supplier/portal/records')
  supplierUpload(@Headers('x-supplier-token') token: string, @Body() body: { title: string; body: string }) {
    return this.vendors.portalUpload(token, body);
  }

  @Get('benchmarks')
  @RequirePermissions('benchmark.read')
  benchmarkList(@CurrentUser() user: AuthUser) {
    return this.benchmarks.list(user.organizationId);
  }

  @Post('benchmarks')
  @RequirePermissions('benchmark.read')
  compare(@CurrentUser() user: AuthUser, @Body() body: { current: number | null; prior: number | null; sampleSize: number; formulaVersion?: string; priorFormula?: string; crosswalkApproved?: boolean; cohort?: string }) {
    return this.benchmarks.compare(user, body);
  }

  @Get('ops/metrics')
  @RequirePermissions('ops.read')
  metrics(@CurrentUser() user: AuthUser) {
    return this.ops.metrics(user.organizationId);
  }

  @Get('ops/license')
  @RequirePermissions('ops.read')
  license(@CurrentUser() user: AuthUser) {
    return this.ops.license(user.organizationId);
  }

  @Post('ops/license')
  @RequirePermissions('admin.manage')
  importLicense(@CurrentUser() user: AuthUser, @Body() body: { payload: { installationId: string; features: string[]; validUntil: string }; signature: string }) {
    return this.ops.importLicense(user, body);
  }

  @Get('reports/snapshots/:id/export.pdf')
  @RequirePermissions('report.generate')
  async exportPdf(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const pdf = await this.reports.exportPdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.attachment('readiness-report.pdf');
    res.send(pdf);
  }

  @Get('reports/snapshots/:id/export.docx')
  @RequirePermissions('report.generate')
  async exportDocx(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const docx = await this.reports.exportDocx(user, id);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.attachment('readiness-report.docx');
    res.send(docx);
  }
}
