import { MonitoringService } from '../monitoring/monitoring.service';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { ProcessingService } from '../documents/processing.service';
import { OutboxService } from '../events/outbox.service';
import { SlaService } from '../sla/sla.service';
import { CollectionService } from '../collection/collection.service';
import { RisksService } from '../risks/risks.service';
import { VendorsService } from '../vendors/vendors.service';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class JobRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobRunner.name);
  private connection?: IORedis;
  private queue?: Queue;
  private worker?: Worker;
  private slaTimer?: NodeJS.Timeout;

  constructor(
    private readonly processing: ProcessingService,
    private readonly outbox: OutboxService,
    private readonly monitoring: MonitoringService,
    private readonly sla: SlaService,
    private readonly collection: CollectionService,
    private readonly risks: RisksService,
    private readonly vendors: VendorsService,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    this.outbox.start();
    this.slaTimer = setInterval(() => {
      void this.tickSla();
    }, 60_000);
    this.slaTimer.unref?.();
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    try {
      const connection = new IORedis(url, { maxRetriesPerRequest: null, lazyConnect: true });
      this.connection = connection;
      connection.on('error', error => this.logger.warn(error.message));
      await connection.connect();
      this.queue = new Queue('document-processing', { connection });
      this.queue.on('error', error => this.logger.error(error.message));
      this.worker = new Worker(
        'document-processing',
        async (job) => {
          await this.processing.processVersion(job.data.versionId as string, true);
        },
        { connection },
      );
      this.worker.on('error', error => this.logger.error(error.message));
      this.logger.log('Document processing worker started');
    } catch (error) {
      await this.closeQueue();
      this.logger.warn(`BullMQ unavailable, processing will run inline: ${String(error)}`);
    }
    void this.refreshIndex();
  }

  private async refreshIndex() {
    try {
      const result = await this.processing.indexExistingChunks();
      this.logger.log(`Indexed ${result.indexed} existing document chunks`);
    } catch (error) {
      this.logger.warn(`Existing chunk index skipped: ${String(error)}`);
    }
  }

  private async tickSla() {
    try {
      const organizations = await this.prisma.organization.findMany({ select: { id: true } });
      for (const organization of organizations) {
        for (const job of [this.sla, this.collection, this.monitoring, this.risks, this.vendors]) {
          try { await job.tick(organization.id); }
          catch (error) { this.logger.warn(job.constructor.name + ' failed: ' + String(error)); }
        }
      }
    } catch (error) {
      this.logger.warn(`SLA tick skipped: ${String(error)}`);
    }
  }

  async onModuleDestroy() {
    if (this.slaTimer) clearInterval(this.slaTimer);
    this.outbox.stop();
    await this.closeQueue();
  }

  private async closeQueue() {
    try {
      await this.worker?.close();
      await this.queue?.close();
    } finally {
      this.connection?.disconnect();
      this.queue = undefined;
      this.worker = undefined;
      this.connection = undefined;
    }
  }

  async enqueue(versionId: string) {
    if (this.queue) {
      await this.queue.add('process', { versionId }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 }, removeOnComplete: 100 });
      return;
    }
    await this.processing.processVersion(versionId);
  }
}
