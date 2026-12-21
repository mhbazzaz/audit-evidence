import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { ProcessingService } from '../documents/processing.service';

@Injectable()
export class JobRunner implements OnModuleInit {
  private readonly logger = new Logger(JobRunner.name);
  private queue?: Queue;
  private worker?: Worker;

  constructor(private readonly processing: ProcessingService) {}

  async onModuleInit() {
    const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
    try {
      const connection = new IORedis(url, { maxRetriesPerRequest: null, lazyConnect: true });
      await connection.connect();
      this.queue = new Queue('document-processing', { connection });
      this.worker = new Worker(
        'document-processing',
        async (job) => {
          await this.processing.processVersion(job.data.versionId as string);
        },
        { connection: new IORedis(url, { maxRetriesPerRequest: null }) },
      );
      this.logger.log('Document processing worker started');
    } catch (error) {
      this.logger.warn(`BullMQ unavailable, processing will run inline: ${String(error)}`);
    }
    try {
      const result = await this.processing.indexExistingChunks();
      this.logger.log(`Indexed ${result.indexed} existing document chunks`);
    } catch (error) {
      this.logger.warn(`Existing chunk index skipped: ${String(error)}`);
    }
  }

  async enqueue(versionId: string) {
    if (this.queue) {
      await this.queue.add('process', { versionId }, { attempts: 3, removeOnComplete: 100 });
      return;
    }
    await this.processing.processVersion(versionId);
  }
}
