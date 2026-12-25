import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import { RequirePermissions } from '../auth/permissions.decorator';
import { AuthUser } from '../auth/auth.types';
import { CatalogService } from '../catalog/catalog.service';
import { DocumentsService } from '../documents/documents.service';
import { EvidenceService } from '../evidence/evidence.service';
import { AuditsService } from '../audits/audits.service';
import { ComplianceService } from '../compliance/compliance.service';
import { SearchService } from '../search/search.service';
import { RagService } from '../ai/rag.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminService } from '../admin/admin.service';
import { OrganizationService } from '../organization/organization.service';
import { OutboxService } from '../events/outbox.service';
import { IdempotencyService } from '../events/idempotency.service';
import { RequestsService } from '../requests/requests.service';
import { SlaService } from '../sla/sla.service';
import { AssessmentsService } from '../assessments/assessments.service';
import { ReportsService } from '../reports/reports.service';
import { MappingsService } from '../mappings/mappings.service';
import { ApplicabilityDecision, MappingStrength } from '@prisma/client';
import type { FrameworkFixture } from '../domain/framework-fixtures';
import { CollectionService } from '../collection/collection.service';
import { MonitoringService } from '../monitoring/monitoring.service';
import { RisksService } from '../risks/risks.service';
import { DesignerService } from '../workflows/designer.service';
import { PlanningService } from '../planning/planning.service';
import type { WorkflowGraph } from '../domain/workflow-graph';
import { AuditStatus, FindingSeverity, RemediationStatus, RequestStatus } from '@prisma/client';
import { parsePage, pageResult } from '../common/pagination';
import { PrismaService } from '../common/prisma.service';
import { filtersFor } from '../access/filters';
import { localeFromRequest, type Locale } from '../common/locale';

@ApiBearerAuth()
@ApiTags('api')
@Controller()
export class ApiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly documents: DocumentsService,
    private readonly evidence: EvidenceService,
    private readonly audits: AuditsService,
    private readonly compliance: ComplianceService,
    private readonly search: SearchService,
    private readonly rag: RagService,
    private readonly notifications: NotificationsService,
    private readonly admin: AdminService,
    private readonly organization: OrganizationService,
    private readonly outbox: OutboxService,
    private readonly idempotency: IdempotencyService,
    private readonly requests: RequestsService,
    private readonly sla: SlaService,
    private readonly assessments: AssessmentsService,
    private readonly reports: ReportsService,
    private readonly mappings: MappingsService,
    private readonly collection: CollectionService,
    private readonly monitoring: MonitoringService,
    private readonly risks: RisksService,
    private readonly designer: DesignerService,
    private readonly planning: PlanningService,
  ) {}

  @Get('auth/me')
  me(@CurrentUser() user: AuthUser) {
    return this.catalog.me(user);
  }

  @Get('standards')
  @RequirePermissions('control.read')
  standards(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; q?: string }) {
    return this.catalog.listStandards(user.organizationId, query);
  }

  @Get('standards/:id')
  @RequirePermissions('control.read')
  standard(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.catalog.getStandard(user.organizationId, id);
  }

  @Post('standards')
  @RequirePermissions('control.manage')
  createStandard(
    @CurrentUser() user: AuthUser,
    @Body() body: { code: string; name: string; version: string; description?: string },
    @Req() req: Request,
  ) {
    return this.catalog.createStandard(user, body, req.ip);
  }

  @Post('standards/:id/requirements')
  @RequirePermissions('control.manage')
  addRequirement(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { code: string; title: string; description?: string },
  ) {
    return this.catalog.addRequirement(user, id, body);
  }

  @Get('controls')
  @RequirePermissions('control.read')
  controls(
    @CurrentUser() user: AuthUser,
    @Query() query: { page?: string; pageSize?: string; q?: string; standardId?: string },
  ) {
    return this.catalog.listControls(user.organizationId, query);
  }

  @Get('controls/:id')
  @RequirePermissions('control.read')
  control(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.catalog.getControl(user.organizationId, id);
  }

  @Post('controls')
  @RequirePermissions('control.manage')
  createControl(
    @CurrentUser() user: AuthUser,
    @Body() body: { standardId: string; code: string; title: string; description?: string; requirementIds?: string[] },
    @Req() req: Request,
  ) {
    return this.catalog.createControl(user, body, req.ip);
  }

  @Get('documents')
  @RequirePermissions('document.read')
  documentsList(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; q?: string; from?: string; to?: string }) {
    return this.documents.list(user.organizationId, query, user);
  }

  @Get('documents/:id')
  @RequirePermissions('document.read')
  document(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.documents.get(user.organizationId, id, user);
  }

  @Post('documents')
  @RequirePermissions('document.manage')
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    @Body('title') title: string,
    @Req() req: Request,
  ) {
    return this.documents.upload(user, file, title, req.ip);
  }

  @Post('documents/:id/versions')
  @RequirePermissions('document.manage')
  @UseInterceptors(FileInterceptor('file'))
  addVersion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    @Req() req: Request,
  ) {
    return this.documents.addVersion(user, id, file, req.ip);
  }

  @Get('documents/:id/download')
  @RequirePermissions('document.read')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('version') version: string | undefined,
    @Res() res: Response,
  ) {
    const file = await this.documents.download(user.organizationId, id, version ? Number(version) : undefined, user);
    res.attachment(file.version.fileName);
    res.setHeader('Content-Type', file.version.mimeType);
    res.send(file.buffer);
  }

  @Get('evidence')
  @RequirePermissions('evidence.read')
  evidenceList(
    @CurrentUser() user: AuthUser,
    @Query() query: { page?: string; pageSize?: string; q?: string; status?: string; from?: string; to?: string },
  ) {
    return this.evidence.list(user.organizationId, query, user);
  }

  @Get('evidence/:id')
  @RequirePermissions('evidence.read')
  evidenceItem(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.evidence.get(user.organizationId, id, user);
  }

  @Get('evidence/:id/submissions')
  @RequirePermissions('evidence.read')
  evidenceSubmissions(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.evidence.listSubmissions(user.organizationId, id, user);
  }

  @Get('evidence/:id/export')
  @RequirePermissions('evidence.read')
  evidenceExport(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.evidence.exportReview(user.organizationId, id, user);
  }

  @Get('evidence/:id/submissions/:submissionId/documents/:versionId/download')
  @RequirePermissions('evidence.read')
  async downloadSubmissionDocument(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('submissionId') submissionId: string,
    @Param('versionId') versionId: string,
    @Res() res: Response,
  ) {
    const file = await this.evidence.downloadSubmissionDocument(user.organizationId, id, submissionId, versionId, user);
    res.attachment(file.version.fileName);
    res.setHeader('Content-Type', file.version.mimeType);
    res.send(file.buffer);
  }

  @Post('evidence')
  @RequirePermissions('evidence.create')
  createEvidence(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      title: string;
      description?: string;
      validFrom?: string;
      validUntil?: string;
      controlIds?: string[];
      documentIds?: string[];
    },
    @Req() req: Request,
  ) {
    return this.evidence.create(user, body, req.ip);
  }

  @Patch('evidence/:id')
  @RequirePermissions('evidence.update')
  updateEvidence(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { title?: string; description?: string; validFrom?: string; validUntil?: string },
  ) {
    return this.evidence.update(user, id, body);
  }

  @Post('evidence/:id/controls')
  @RequirePermissions('evidence.update')
  mapControl(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { controlId: string }) {
    return this.evidence.mapControl(user, id, body.controlId);
  }

  @Post('evidence/:id/documents')
  @RequirePermissions('evidence.update')
  attachDocument(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { documentId: string }) {
    return this.evidence.attachDocument(user, id, body.documentId);
  }

  @Post('evidence/:id/submit')
  @RequirePermissions('evidence.submit')
  submit(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Req() req: Request,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.idempotency.replayOrStore(user.organizationId, idempotencyKey && user.id + '/' + idempotencyKey,
      { id, action: 'submit' }, async tx => {
        await this.evidence.submit(user, id, req.ip, tx);
        return { id };
      }).then(() => this.evidence.get(user.organizationId, id, user));
  }

  @Post('evidence/:id/approve')
  @RequirePermissions('evidence.approve')
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { comment?: string },
    @Req() req: Request,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.idempotency.replayOrStore(user.organizationId, idempotencyKey && user.id + '/' + idempotencyKey,
      { id, action: 'approve', comment: body.comment }, async tx => {
        await this.evidence.approve(user, id, body.comment, req.ip, tx);
        return { id };
      }).then(() => this.evidence.get(user.organizationId, id, user));
  }

  @Post('evidence/:id/reject')
  @RequirePermissions('evidence.reject')
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { comment: string },
    @Req() req: Request,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.idempotency.replayOrStore(user.organizationId, idempotencyKey && user.id + '/' + idempotencyKey,
      { id, action: 'reject', comment: body.comment }, async tx => {
        await this.evidence.reject(user, id, body.comment, req.ip, tx);
        return { id };
      }).then(() => this.evidence.get(user.organizationId, id, user));
  }

  @Post('evidence/:id/reconcile')
  @RequirePermissions('evidence.approve')
  reconcile(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { note: string },
    @Req() req: Request,
  ) {
    return this.evidence.reconcile(user, id, body.note, req.ip);
  }

  @Get('audits')
  @RequirePermissions('audit.read')
  auditsList(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; q?: string; from?: string; to?: string; status?: string }) {
    return this.audits.list(user.organizationId, query, user);
  }

  @Get('audits/:id')
  @RequirePermissions('audit.read')
  audit(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.audits.get(user.organizationId, id, user);
  }

  @Post('audits')
  @RequirePermissions('audit.create')
  createAudit(
    @CurrentUser() user: AuthUser,
    @Body()
    body: { name: string; scope: string; startsOn: string; endsOn: string; standardIds?: string[]; controlIds?: string[] },
    @Req() req: Request,
  ) {
    return this.audits.create(user, body, req.ip);
  }

  @Patch('audits/:id')
  @RequirePermissions('audit.update')
  updateAudit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { status: AuditStatus }) {
    return this.audits.updateStatus(user, id, body.status);
  }

  @Post('audits/:id/requests')
  @RequirePermissions('audit.update')
  createRequest(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { controlId: string; evidenceNeeded: string; ownerId: string; dueDate: string },
  ) {
    return this.audits.createRequest(user, id, body);
  }

  @Post('audit-requests/:id/comments')
  @RequirePermissions('audit.read')
  commentRequest(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { body: string; visibility?: string }) {
    return this.requests.comment(user, id, body.body, body.visibility);
  }

  @Patch('audit-requests/:id')
  @RequirePermissions('audit.update')
  updateRequest(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { status: RequestStatus }) {
    return this.audits.updateRequest(user, id, body.status);
  }

  @Post('audits/:id/findings')
  @RequirePermissions('audit.update')
  createFinding(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body()
    body: {
      severity: FindingSeverity;
      description: string;
      recommendation: string;
      ownerId: string;
      dueDate: string;
      controlId?: string;
      evidenceId?: string;
    },
  ) {
    return this.audits.createFinding(user, id, body);
  }

  @Get('findings')
  @RequirePermissions('audit.read')
  findings(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; status?: string; from?: string; to?: string }) {
    return this.audits.listFindings(user.organizationId, query, user);
  }

  @Get('findings/:id')
  @RequirePermissions('audit.read')
  finding(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.audits.getFinding(user.organizationId, id, user);
  }

  @Post('findings/:id/remediations')
  @RequirePermissions('audit.update')
  createRemediation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { action: string; ownerId: string; dueDate: string },
  ) {
    return this.audits.createRemediation(user, id, body);
  }

  @Patch('remediations/:id')
  @RequirePermissions('audit.update')
  updateRemediation(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { status?: RemediationStatus; evidenceId?: string },
  ) {
    return this.audits.updateRemediation(user, id, body);
  }

  @Get('compliance/dashboard')
  @RequirePermissions('control.read')
  dashboard(@CurrentUser() user: AuthUser, @Req() req: Request & { locale?: Locale }) {
    return this.compliance.dashboard(user.organizationId, undefined, localeFromRequest(req), user);
  }

  @Get('search')
  @RequirePermissions('search.read')
  async searchEvidence(
    @CurrentUser() user: AuthUser,
    @Query() query: { q?: string; page?: string; pageSize?: string },
  ) {
    const { page, pageSize, skip } = parsePage(query);
    const q = query.q?.trim() ?? '';
    const { document } = await filtersFor(this.prisma, user);
    if (!q) {
      const where = { version: { document } };
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.documentChunk.findMany({
          where, skip, take: pageSize,
          orderBy: [{ versionId: 'asc' }, { chunkIndex: 'asc' }],
          select: {
            page: true, chunkIndex: true, content: true,
            version: { select: { documentId: true, version: true, document: { select: { title: true } } } },
          },
        }),
        this.prisma.documentChunk.count({ where }),
      ]);
      const items = rows.map(({ version, ...chunk }) => ({
        ...chunk, documentId: version.documentId, documentTitle: version.document.title, version: version.version, score: 1,
      }));
      return { ...pageResult(items, total, page, pageSize), query: q };
    }
    const docs = await this.prisma.document.findMany({ where: document, select: { id: true } });
    const matches = docs.length ? await this.search.lexicalSearch(user.organizationId, q, 100, docs.map(doc => doc.id)) : [];
    return { ...pageResult(matches.slice(skip, skip + pageSize), matches.length, page, pageSize), query: q };
  }

  @Post('ai/ask')
  @RequirePermissions('ai.use')
  ask(
    @CurrentUser() user: AuthUser,
    @Body() body: { question: string; controlId?: string },
    @Req() req: Request & { locale?: Locale },
  ) {
    return this.rag.ask(user.organizationId, body.question, body.controlId, localeFromRequest(req), user);
  }

  @Post('ai/controls/:id/analyze')
  @RequirePermissions('ai.use')
  analyze(@CurrentUser() user: AuthUser, @Param('id') id: string, @Req() req: Request & { locale?: Locale }) {
    return this.rag.analyzeControl(user.organizationId, id, localeFromRequest(req), user);
  }

  @Get('notifications')
  notificationsList(@CurrentUser() user: AuthUser, @Req() req: Request & { locale?: Locale }) {
    return this.notifications.list(user.organizationId, user.id, localeFromRequest(req));
  }

  @Post('notifications/:id/read')
  readNotification(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notifications.markRead(user.organizationId, user.id, id);
  }

  @Get('reports/readiness')
  @RequirePermissions('report.generate')
  readiness(@CurrentUser() user: AuthUser, @Req() req: Request & { locale?: Locale }) {
    return this.compliance.dashboard(user.organizationId, undefined, localeFromRequest(req), user);
  }

  @Get('reports/analytics')
  @RequirePermissions('report.generate')
  analytics(
    @CurrentUser() user: AuthUser,
    @Query() query: { from?: string; to?: string },
    @Req() req: Request & { locale?: Locale },
  ) {
    return this.compliance.dashboard(user.organizationId, query, localeFromRequest(req), user);
  }

  @Get('admin/users')
  @RequirePermissions('admin.manage')
  users(@CurrentUser() user: AuthUser) {
    return this.admin.users(user.organizationId);
  }

  @Get('admin/roles')
  @RequirePermissions('admin.manage')
  roles(@CurrentUser() user: AuthUser) {
    return this.admin.roles(user.organizationId);
  }

  @Patch('admin/users/:id/roles')
  @RequirePermissions('admin.manage')
  setRoles(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { roleIds: string[] }) {
    return this.admin.setRoles(user, id, body.roleIds);
  }

  @Get('admin/audit-logs')
  @RequirePermissions('admin.manage')
  auditLogs(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string }) {
    return this.admin.auditLogs(user.organizationId, query);
  }

  @Post('admin/reindex')
  @RequirePermissions('admin.manage')
  reindex(@CurrentUser() user: AuthUser) {
    return this.admin.reindex(user.organizationId);
  }

  @Get('organization/units')
  @RequirePermissions('admin.manage')
  units(@CurrentUser() user: AuthUser) {
    return this.organization.listUnits(user.organizationId);
  }

  @Post('organization/units')
  @RequirePermissions('admin.manage')
  createUnit(@CurrentUser() user: AuthUser, @Body() body: { code: string; name: string; parentId?: string }) {
    return this.organization.createUnit(user, body);
  }

  @Patch('organization/units/:id')
  @RequirePermissions('admin.manage')
  moveUnit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { parentId: string | null }) {
    return this.organization.moveUnit(user, id, body.parentId);
  }

  @Post('organization/units/:id/members')
  @RequirePermissions('admin.manage')
  addMember(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { userId: string }) {
    return this.organization.addMember(user, id, body.userId);
  }

  @Get('organization/classifications')
  @RequirePermissions('control.read')
  classifications(@CurrentUser() user: AuthUser) {
    return this.organization.listClassifications(user.organizationId);
  }

  @Get('organization/assets')
  @RequirePermissions('admin.manage')
  assets(@CurrentUser() user: AuthUser) {
    return this.organization.listAssets(user.organizationId);
  }

  @Post('organization/assets')
  @RequirePermissions('admin.manage')
  createAsset(
    @CurrentUser() user: AuthUser,
    @Body() body: { code: string; name: string; description?: string; unitId?: string; classificationId?: string },
  ) {
    return this.organization.createAsset(user, body);
  }

  @Get('organization/delegations')
  @RequirePermissions('admin.manage')
  delegations(@CurrentUser() user: AuthUser) {
    return this.organization.listDelegations(user.organizationId);
  }

  @Post('organization/delegations')
  @RequirePermissions('admin.manage')
  delegate(
    @CurrentUser() user: AuthUser,
    @Body() body: { granteeId: string; unitId: string; reason: string; startsAt: string; endsAt: string },
  ) {
    return this.organization.delegate(user, body);
  }

  @Get('organization/substitutes')
  @RequirePermissions('admin.manage')
  substitutes(@CurrentUser() user: AuthUser) {
    return this.organization.listSubstitutes(user.organizationId);
  }

  @Post('organization/substitutes')
  @RequirePermissions('admin.manage')
  substitute(
    @CurrentUser() user: AuthUser,
    @Body() body: { principalId: string; substituteId: string; reason: string; startsAt: string; endsAt: string },
  ) {
    return this.organization.substitute(user, body);
  }

  @Get('admin/outbox')
  @RequirePermissions('admin.manage')
  outboxEvents(@CurrentUser() user: AuthUser, @Query('deadLetters') deadLetters?: string) {
    return this.outbox.list(user.organizationId, deadLetters === 'true');
  }

  @Post('admin/outbox/:id/replay')
  @RequirePermissions('admin.manage')
  replayOutbox(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.outbox.replay(user.organizationId, id);
  }

  @Get('audit-requests')
  @RequirePermissions('audit.read')
  requestInbox(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; mine?: string }) {
    return this.requests.inbox(user, query);
  }

  @Get('audit-requests/:id')
  @RequirePermissions('audit.read')
  requestItem(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.requests.get(user, id);
  }

  @Post('audit-requests/:id/responses')
  @RequirePermissions('audit.read')
  respond(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { notes: string; evidenceIds?: string[] }) {
    return this.requests.respond(user, id, body);
  }

  @Post('audit-requests/:id/submit')
  @RequirePermissions('audit.read')
  submitResponse(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.requests.submit(user, id);
  }

  @Post('audit-requests/:id/accept')
  @RequirePermissions('audit.update')
  acceptResponse(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { note?: string }) {
    return this.requests.accept(user, id, body.note);
  }

  @Post('audit-requests/:id/return')
  @RequirePermissions('audit.update')
  returnResponse(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { reason: string }) {
    return this.requests.returnResponse(user, id, body.reason);
  }

  @Post('audit-requests/:id/reassign')
  @RequirePermissions('audit.update')
  reassign(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { ownerId: string }) {
    return this.requests.reassign(user, id, body.ownerId);
  }

  @Post('audit-requests/:id/extensions')
  @RequirePermissions('audit.read')
  requestExtension(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { reason: string; proposedDue: string },
  ) {
    return this.requests.requestExtension(user, id, body);
  }

  @Post('audit-requests/:id/extensions/:extensionId/approve')
  @RequirePermissions('audit.update')
  approveExtension(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('extensionId') extensionId: string) {
    return this.requests.decideExtension(user, id, extensionId, true);
  }

  @Get('sla-policies')
  @RequirePermissions('audit.read')
  slaPolicies(@CurrentUser() user: AuthUser) {
    return this.sla.list(user.organizationId);
  }

  @Post('sla-policies')
  @RequirePermissions('admin.manage')
  createSla(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; appliesTo: string; hours: number; reminderHours?: number; severity?: string },
  ) {
    return this.sla.createPolicy(user, body);
  }

  @Get('sla-policies/holidays')
  @RequirePermissions('audit.read')
  holidays(@CurrentUser() user: AuthUser) {
    return this.sla.holidays(user.organizationId);
  }

  @Post('sla-policies/holidays')
  @RequirePermissions('admin.manage')
  addHoliday(@CurrentUser() user: AuthUser, @Body() body: { day: string; name: string }) {
    return this.sla.addHoliday(user, body);
  }

  @Post('sla-policies/simulate')
  @RequirePermissions('audit.read')
  simulateSla(@CurrentUser() user: AuthUser, @Body() body: { start: string; hours: number; pauseHours?: number }) {
    return this.sla.simulate(user.organizationId, body);
  }

  @Post('sla-policies/tick')
  @RequirePermissions('admin.manage')
  tickSla(@CurrentUser() user: AuthUser) {
    return this.sla.tick(user.organizationId);
  }

  @Post('evidence/:id/assessments')
  @RequirePermissions('evidence.read')
  assess(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { scores?: Record<string, { score: number | null; reason: string }>; reason?: string },
  ) {
    return this.assessments.assess(user, id, body.scores ? body : undefined);
  }

  @Get('evidence/:id/assessments')
  @RequirePermissions('evidence.read')
  assessmentHistory(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.assessments.history(user, id);
  }

  @Get('quality-rubrics')
  @RequirePermissions('evidence.read')
  rubrics(@CurrentUser() user: AuthUser) {
    return this.assessments.rubrics(user.organizationId);
  }

  @Get('reports/personas/:persona')
  @RequirePermissions('report.generate')
  personaReport(
    @CurrentUser() user: AuthUser,
    @Param('persona') persona: string,
    @Query() query: { from?: string; to?: string },
    @Req() req: Request & { locale?: Locale },
  ) {
    return this.reports.persona(user, persona, query, localeFromRequest(req));
  }

  @Post('reports/snapshots')
  @RequirePermissions('report.generate')
  snapshotReport(
    @CurrentUser() user: AuthUser,
    @Body() body: { persona: string; from?: string; to?: string },
    @Req() req: Request & { locale?: Locale },
  ) {
    return this.reports.snapshot(user, body.persona, body, localeFromRequest(req));
  }

  @Get('reports/snapshots/:id/export')
  @RequirePermissions('report.generate')
  async exportSnapshot(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const csv = await this.reports.exportCsv(user, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.attachment('readiness-report.csv');
    res.send(csv);
  }

  @Get('common-controls')
  @RequirePermissions('control.read')
  commonControls(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; q?: string }) {
    return this.mappings.listCommonControls(user.organizationId, query);
  }

  @Post('common-controls')
  @RequirePermissions('control.manage')
  createCommonControl(@CurrentUser() user: AuthUser, @Body() body: { code: string; title: string; description?: string }) {
    return this.mappings.createCommonControl(user, body);
  }

  @Get('common-controls/:id')
  @RequirePermissions('control.read')
  commonControl(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.getCommonControl(user.organizationId, id);
  }

  @Post('common-controls/:id/evidence')
  @RequirePermissions('control.manage')
  attachCommonEvidence(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { evidenceId: string }) {
    return this.mappings.attachEvidence(user, id, body.evidenceId);
  }

  @Get('framework-mappings')
  @RequirePermissions('control.read')
  mappingMatrix(
    @CurrentUser() user: AuthUser,
    @Query() query: { page?: string; pageSize?: string; standardId?: string },
  ) {
    return this.mappings.matrix(user.organizationId, query);
  }

  @Post('framework-mappings')
  @RequirePermissions('control.manage')
  createMapping(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      commonControlId: string;
      targetControlId: string;
      strength: MappingStrength;
      applicability?: ApplicabilityDecision;
      rationale: string;
      confidence?: number;
      origin?: string;
      inferredFromMappingId?: string;
      validFrom?: string;
      validUntil?: string;
    },
  ) {
    return this.mappings.createMapping(user, body);
  }

  @Post('framework-mappings/:id/approve')
  @RequirePermissions('control.manage')
  approveMapping(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.approveMapping(user, id);
  }

  @Post('framework-mappings/:id/retire')
  @RequirePermissions('control.manage')
  retireMapping(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.retireMapping(user, id);
  }

  @Get('framework-mappings/reuse')
  @RequirePermissions('control.read')
  reuse(@CurrentUser() user: AuthUser) {
    return this.mappings.reuse(user.organizationId);
  }

  @Get('framework-mappings/coverage')
  @RequirePermissions('control.read')
  mappedCoverage(
    @CurrentUser() user: AuthUser,
    @Query() query: { standardId?: string },
    @Req() req: Request & { locale?: Locale },
  ) {
    return this.mappings.coverage(user.organizationId, query.standardId, localeFromRequest(req), user);
  }

  @Get('framework-mappings/impact')
  @RequirePermissions('control.read')
  mappingImpact(
    @CurrentUser() user: AuthUser,
    @Query() query: { code: string; fromVersion: string; toVersion: string },
  ) {
    return this.mappings.impact(user.organizationId, query.code, query.fromVersion, query.toVersion);
  }

  @Post('applicability')
  @RequirePermissions('control.manage')
  applicability(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      standardId: string;
      controlId?: string;
      decision: ApplicabilityDecision;
      rationale: string;
      validFrom?: string;
      validUntil?: string;
    },
  ) {
    return this.mappings.recordApplicability(user, body);
  }

  @Get('framework-imports/fixtures')
  @RequirePermissions('control.read')
  fixtures() {
    return this.mappings.fixtures();
  }

  @Get('framework-imports')
  @RequirePermissions('control.read')
  imports(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string }) {
    return this.mappings.listImports(user.organizationId, query);
  }

  @Post('framework-imports/preview')
  @RequirePermissions('control.manage')
  previewImport(
    @CurrentUser() user: AuthUser,
    @Body() body: { fixtureCode?: string; fixtureVersion?: string; payload?: FrameworkFixture },
  ) {
    return this.mappings.previewImport(user, body);
  }

  @Get('framework-imports/:id/diff')
  @RequirePermissions('control.read')
  importDiff(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.diffImport(user.organizationId, id);
  }

  @Post('framework-imports/:id/validate')
  @RequirePermissions('control.manage')
  validateImport(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.validateImport(user, id);
  }

  @Post('framework-imports/:id/approve')
  @RequirePermissions('control.manage')
  approveImport(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.approveImport(user, id);
  }

  @Post('framework-imports/:id/activate')
  @RequirePermissions('control.manage')
  activateImport(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.activateImport(user, id);
  }

  @Post('framework-imports/:id/retire')
  @RequirePermissions('control.manage')
  retireImport(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.mappings.retireImport(user, id);
  }

  @Get('connectors/catalog')
  @RequirePermissions('collection.read')
  connectorCatalog() {
    return this.collection.catalog();
  }

  @Get('connectors')
  @RequirePermissions('collection.read')
  connectors(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string }) {
    return this.collection.listConnectors(user.organizationId, query);
  }

  @Post('connectors')
  @RequirePermissions('connector.manage')
  createConnector(
    @CurrentUser() user: AuthUser,
    @Body() body: { adapterCode: string; name: string; credentialRef: string; destinations: string[]; fixtureMode?: boolean },
  ) {
    return this.collection.createConnector(user, body);
  }

  @Post('connectors/:id/test')
  @RequirePermissions('connector.manage')
  testConnector(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.collection.testConnector(user, id);
  }

  @Post('connectors/:id/enable')
  @RequirePermissions('connector.manage')
  enableConnector(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.collection.setEnabled(user, id, true);
  }

  @Post('connectors/:id/disable')
  @RequirePermissions('connector.manage')
  disableConnector(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.collection.setEnabled(user, id, false);
  }

  @Post('connectors/:id/rotate')
  @RequirePermissions('connector.manage')
  rotateConnector(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { credentialRef: string }) {
    return this.collection.rotateCredential(user, id, body.credentialRef);
  }

  @Post('connectors/:id/schedule')
  @RequirePermissions('connector.manage')
  scheduleConnector(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { intervalHours: number }) {
    return this.collection.schedule(user, id, body.intervalHours);
  }

  @Post('connectors/:id/runs')
  @RequirePermissions('collection.run')
  runConnector(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { interruptAfterPage?: number; replayOfId?: string },
  ) {
    return this.collection.run(user, id, body);
  }

  @Get('collection-runs')
  @RequirePermissions('collection.read')
  collectionRuns(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; connectorId?: string }) {
    return this.collection.listRuns(user.organizationId, query);
  }

  @Get('collection-runs/:id')
  @RequirePermissions('collection.read')
  collectionRun(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.collection.getRun(user.organizationId, id);
  }

  @Post('collection-runs/:id/cancel')
  @RequirePermissions('collection.run')
  cancelRun(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.collection.cancel(user, id);
  }

  @Get('collectors')
  @RequirePermissions('collection.read')
  collectors(@CurrentUser() user: AuthUser) {
    return this.collection.listCollectors(user.organizationId);
  }

  @Post('collectors')
  @RequirePermissions('connector.manage')
  enrollCollector(@CurrentUser() user: AuthUser, @Body() body: { name: string; fingerprint: string }) {
    return this.collection.enrollCollector(user, body);
  }

  @Post('collectors/:id/revoke')
  @RequirePermissions('connector.manage')
  revokeCollector(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.collection.revokeCollector(user, id);
  }

  @Get('control-tests')
  @RequirePermissions('controltest.read')
  controlTests(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string }) {
    return this.monitoring.listRules(user.organizationId, query);
  }

  @Post('control-tests')
  @RequirePermissions('controltest.manage')
  createControlTest(
    @CurrentUser() user: AuthUser,
    @Body() body: { code: string; title: string; evaluator: string; frequency: string; controlId?: string; adapterCode?: string },
  ) {
    return this.monitoring.createRule(user, body);
  }

  @Post('control-tests/:id/simulate')
  @RequirePermissions('controltest.read')
  simulateControlTest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.monitoring.simulate(user, id);
  }

  @Post('control-tests/:id/execute')
  @RequirePermissions('controltest.manage')
  executeControlTest(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.monitoring.execute(user, id);
  }

  @Get('control-tests/:id/runs')
  @RequirePermissions('controltest.read')
  controlTestHistory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query() query: { page?: string; pageSize?: string },
  ) {
    return this.monitoring.history(user.organizationId, id, query);
  }

  @Post('control-tests/:id/exceptions')
  @RequirePermissions('controltest.manage')
  controlTestException(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { rationale: string; expiresAt: string },
  ) {
    return this.monitoring.addException(user, id, body);
  }

  @Get('risks')
  @RequirePermissions('risk.read')
  risksList(@CurrentUser() user: AuthUser, @Query() query: { page?: string; pageSize?: string; q?: string }) {
    return this.risks.list(user.organizationId, query);
  }

  @Post('risks')
  @RequirePermissions('risk.manage')
  createRisk(@CurrentUser() user: AuthUser, @Body() body: { code: string; title: string; description?: string }) {
    return this.risks.create(user, body);
  }

  @Get('risks/heatmap')
  @RequirePermissions('risk.read')
  riskHeatmap(@CurrentUser() user: AuthUser, @Query('cell') cell?: string) {
    return this.risks.heatmap(user.organizationId, cell);
  }

  @Get('kris')
  @RequirePermissions('risk.read')
  kris(@CurrentUser() user: AuthUser) {
    return this.risks.kris(user.organizationId);
  }

  @Post('kris')
  @RequirePermissions('risk.manage')
  createKri(@CurrentUser() user: AuthUser, @Body() body: { code: string; name: string; unit: string; threshold: number }) {
    return this.risks.createKri(user, body);
  }

  @Post('kris/:id/observations')
  @RequirePermissions('risk.manage')
  observeKri(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { value: number; observedAt?: string }) {
    return this.risks.observeKri(user, id, body);
  }

  @Post('risks/expire-tick')
  @RequirePermissions('admin.manage')
  expireRisks(@CurrentUser() user: AuthUser) {
    return this.risks.tick(user.organizationId);
  }

  @Get('risks/:id')
  @RequirePermissions('risk.read')
  risk(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.risks.get(user.organizationId, id);
  }

  @Post('risks/:id/assessments')
  @RequirePermissions('risk.manage')
  assessRisk(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { kind: 'INHERENT' | 'RESIDUAL'; likelihood: number; impact: number; justification: string },
  ) {
    return this.risks.assess(user, id, body);
  }

  @Post('risks/:id/treatments')
  @RequirePermissions('risk.manage')
  treatRisk(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { strategy: string; plan: string; cost?: number; dueDate?: string }) {
    return this.risks.treat(user, id, body);
  }

  @Post('risks/:id/acceptances')
  @RequirePermissions('risk.accept')
  acceptRisk(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { rationale: string; expiresAt: string; appetite?: number; compensating?: string },
  ) {
    return this.risks.accept(user, id, body);
  }

  @Get('workflow-definitions')
  @RequirePermissions('audit.read')
  workflowDefinitions(@CurrentUser() user: AuthUser) {
    return this.designer.list(user.organizationId);
  }

  @Get('workflow-assignees')
  @RequirePermissions('audit.read')
  workflowAssignees(@CurrentUser() user: AuthUser) {
    return this.designer.assignees(user.organizationId);
  }

  @Post('workflow-definitions')
  @RequirePermissions('workflow.manage')
  createWorkflow(@CurrentUser() user: AuthUser, @Body() body: { code: string; name: string; engine?: string; graph: WorkflowGraph }) {
    return this.designer.create(user, body);
  }

  @Post('workflow-definitions/validate')
  @RequirePermissions('audit.read')
  validateWorkflow(@Body() body: { graph: WorkflowGraph }) {
    return this.designer.validate(body.graph);
  }

  @Post('workflow-definitions/:id/revisions')
  @RequirePermissions('workflow.manage')
  addWorkflowRevision(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { graph: WorkflowGraph }) {
    return this.designer.addRevision(user, id, body.graph);
  }

  @Post('workflow-definitions/:id/revisions/:revisionId/publish')
  @RequirePermissions('workflow.manage')
  publishWorkflow(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('revisionId') revisionId: string) {
    return this.designer.publish(user, id, revisionId);
  }

  @Post('workflow-definitions/:id/revisions/:revisionId/simulate')
  @RequirePermissions('audit.read')
  simulateWorkflow(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('revisionId') revisionId: string) {
    return this.designer.simulate(user, id, revisionId);
  }

  @Post('workflow-definitions/:id/instances')
  @RequirePermissions('workflow.manage')
  startWorkflow(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { businessKey: string }) {
    return this.designer.start(user, id, body.businessKey);
  }

  @Get('workflow-instances')
  @RequirePermissions('audit.read')
  workflowInstances(@CurrentUser() user: AuthUser) {
    return this.designer.listInstances(user.organizationId);
  }

  @Get('workflow-instances/:id')
  @RequirePermissions('audit.read')
  inspectWorkflow(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.designer.inspect(user.organizationId, id);
  }

  @Post('workflow-instances/:id/retry-remote')
  @RequirePermissions('workflow.manage')
  retryWorkflow(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.designer.retryRemote(user, id);
  }

  @Post('workflow-instances/:id/tasks/:stepId/complete')
  @RequirePermissions('audit.read')
  completeWorkflowTask(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('stepId') stepId: string) {
    return this.designer.complete(user, id, stepId);
  }

  @Get('audit-universe')
  @RequirePermissions('audit.read')
  universe(@CurrentUser() user: AuthUser) {
    return this.planning.universe(user.organizationId);
  }

  @Post('audit-universe')
  @RequirePermissions('audit.plan')
  createUniverse(@CurrentUser() user: AuthUser, @Body() body: { kind: string; code: string; name: string; inherentScore?: number }) {
    return this.planning.createUniverse(user, body);
  }

  @Get('annual-plans')
  @RequirePermissions('audit.read')
  plans(@CurrentUser() user: AuthUser) {
    return this.planning.listPlans(user.organizationId);
  }

  @Post('annual-plans')
  @RequirePermissions('audit.plan')
  createPlan(@CurrentUser() user: AuthUser, @Body() body: { year: number; capacityHours: number }) {
    return this.planning.createPlan(user, body);
  }

  @Get('annual-plans/:id')
  @RequirePermissions('audit.read')
  plan(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.planning.plan(user.organizationId, id);
  }

  @Post('annual-plans/:id/engagements')
  @RequirePermissions('audit.plan')
  addEngagement(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { name: string; hours: number; ownerId: string; startsOn: string; endsOn: string; universeItemId?: string },
  ) {
    return this.planning.addEngagement(user, id, body);
  }

  @Post('samples')
  @RequirePermissions('audit.plan')
  sample(@CurrentUser() user: AuthUser, @Body() body: { population: string[]; sampleSize: number; seed: string; method?: string; auditId?: string }) {
    return this.planning.sample(user, body);
  }

  @Get('workload')
  @RequirePermissions('audit.read')
  workload(@CurrentUser() user: AuthUser) {
    return this.planning.workload(user);
  }

  @Post('workload')
  @RequirePermissions('audit.update')
  startInterval(@CurrentUser() user: AuthUser, @Body() body: { stage: string; eligibleIds: string[]; auditId?: string; startedAt?: string }) {
    return this.planning.startInterval(user, body);
  }

  @Post('workload/:id/complete')
  @RequirePermissions('audit.update')
  completeInterval(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { endedAt?: string }) {
    return this.planning.completeInterval(user, id, body.endedAt);
  }

  @Post('workload/:id/reopen')
  @RequirePermissions('audit.update')
  reopenInterval(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.planning.reopenInterval(user, id);
  }

  @Post('findings/:id/close')
  @RequirePermissions('audit.update')
  closeFinding(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { evidenceId: string; reason?: string }) {
    return this.planning.closeFinding(user, id, body);
  }
}
