import { MulterModule } from '@nestjs/platform-express';
import { uploadLimit } from './domain/file-validation';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './common/prisma.module';
import { CorrelationMiddleware } from './common/correlation.middleware';
import { LocaleMiddleware } from './common/locale.middleware';
import { JwtGuard } from './auth/jwt.guard';
import { PermissionsGuard } from './auth/permissions.guard';
import { AuditLogService } from './audit-log/audit-log.service';
import { NotificationsService } from './notifications/notifications.service';
import { STORAGE_PROVIDER } from './storage/storage.provider';
import { MinioStorage } from './storage/minio.storage';
import { DiskStorage } from './storage/disk.storage';
import { OCR_PROVIDER } from './ocr/ocr.provider';
import { TesseractOcr } from './ocr/tesseract.ocr';
import { AI_PROVIDER, EMBEDDING_PROVIDER } from './ai/ai.provider';
import { OllamaProvider } from './ai/ollama.provider';
import { WORKFLOW_ENGINE } from './workflows/workflow.engine';
import { LocalWorkflowEngine } from './workflows/local.engine';
import { CamundaWorkflowEngine } from './workflows/camunda.engine';
import { SearchService } from './search/search.service';
import { ProcessingService } from './documents/processing.service';
import { JobRunner } from './jobs/job.runner';
import { MalwareScanner } from './malware/malware.scanner';
import { CatalogService } from './catalog/catalog.service';
import { DocumentsService } from './documents/documents.service';
import { EvidenceService } from './evidence/evidence.service';
import { AuditsService } from './audits/audits.service';
import { ComplianceService } from './compliance/compliance.service';
import { RagService } from './ai/rag.service';
import { AdminService } from './admin/admin.service';
import { HealthController } from './health/health.controller';
import { ApiController } from './http/api.controller';
import { EnterpriseController } from './http/enterprise.controller';
import { ScopeService } from './access/scope.service';
import { OrganizationService } from './organization/organization.service';
import { OutboxService } from './events/outbox.service';
import { IdempotencyService } from './events/idempotency.service';
import { RequestsService } from './requests/requests.service';
import { SlaService } from './sla/sla.service';
import { AssessmentsService } from './assessments/assessments.service';
import { ReportsService } from './reports/reports.service';
import { MappingsService } from './mappings/mappings.service';
import { CollectionService } from './collection/collection.service';
import { MonitoringService } from './monitoring/monitoring.service';
import { RisksService } from './risks/risks.service';
import { DesignerService } from './workflows/designer.service';
import { PlanningService } from './planning/planning.service';
import { IntegrityService } from './integrity/integrity.service';
import { GapService } from './ai/gap.service';
import { RegulatoryService } from './regulatory/regulatory.service';
import { VendorsService } from './vendors/vendors.service';
import { BenchmarksService } from './benchmarks/benchmarks.service';
import { OpsService } from './ops/ops.service';

@Module({
  imports: [
    MulterModule.registerAsync({ useFactory: () => ({ limits: { fileSize: uploadLimit(), files: 1 } }) }),
    PrismaModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
    }),
  ],
  controllers: [HealthController, ApiController, EnterpriseController],
  providers: [
    AuditLogService,
    NotificationsService,
    SearchService,
    ProcessingService,
    JobRunner,
    MalwareScanner,
    CatalogService,
    DocumentsService,
    EvidenceService,
    AuditsService,
    ComplianceService,
    RagService,
    AdminService,
    ScopeService,
    OrganizationService,
    OutboxService,
    IdempotencyService,
    RequestsService,
    SlaService,
    AssessmentsService,
    ReportsService,
    MappingsService,
    CollectionService,
    MonitoringService,
    RisksService,
    DesignerService,
    PlanningService,
    IntegrityService,
    GapService,
    RegulatoryService,
    VendorsService,
    BenchmarksService,
    OpsService,
    OllamaProvider,
    LocalWorkflowEngine,
    CamundaWorkflowEngine,
    {
      provide: STORAGE_PROVIDER,
      useFactory: () => (process.env.STORAGE_DRIVER === 'disk' ? new DiskStorage() : new MinioStorage()),
    },
    { provide: OCR_PROVIDER, useClass: TesseractOcr },
    { provide: AI_PROVIDER, useExisting: OllamaProvider },
    { provide: EMBEDDING_PROVIDER, useExisting: OllamaProvider },
    {
      provide: WORKFLOW_ENGINE,
      inject: [LocalWorkflowEngine, CamundaWorkflowEngine],
      useFactory: (local: LocalWorkflowEngine, camunda: CamundaWorkflowEngine) =>
        process.env.WORKFLOW_ENGINE === 'camunda' ? camunda : local,
    },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationMiddleware, LocaleMiddleware).forRoutes('*');
  }
}
