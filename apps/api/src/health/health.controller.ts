import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/permissions.decorator';
import { PrismaService } from '../common/prisma.service';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';
import { SearchService } from '../search/search.service';
import { AI_PROVIDER, AIProvider } from '../ai/ai.provider';
import { WORKFLOW_ENGINE, WorkflowEngine } from '../workflows/workflow.engine';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: SearchService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    @Inject(AI_PROVIDER) private readonly ai: AIProvider,
    @Inject(WORKFLOW_ENGINE) private readonly workflows: WorkflowEngine,
  ) {}

  @Public()
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Public()
  @Get('ready')
  async ready() {
    const [database, storage, elasticsearch, ollama, workflow] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
      this.storage.ping(),
      this.search.ping(),
      this.ai.ping(),
      this.workflows.ping(),
    ]);
    const ready = database && storage;
    return {
      status: ready ? 'ready' : 'degraded',
      dependencies: { database, storage, elasticsearch, ollama, workflow },
    };
  }
}
