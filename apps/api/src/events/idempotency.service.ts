import { ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  digest(body: unknown) {
    return createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');
  }

  async replayOrStore<T>(
    organizationId: string,
    key: string | undefined,
    body: unknown,
    run: () => Promise<T>,
  ): Promise<T> {
    if (!key) return run();
    const digest = this.digest(body);
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: { organizationId_key: { organizationId, key } },
    });
    if (existing) {
      if (existing.digest !== digest) throw new ConflictException('Idempotency key reused with a different body');
      return existing.response as T;
    }
    const response = await run();
    try {
      await this.prisma.idempotencyRecord.create({
        data: {
          organizationId,
          key,
          digest,
          response: response as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      const raced = await this.prisma.idempotencyRecord.findUnique({
        where: { organizationId_key: { organizationId, key } },
      });
      if (raced) {
        if (raced.digest !== digest) throw new ConflictException('Idempotency key reused with a different body');
        return raced.response as T;
      }
      throw error;
    }
    return response;
  }
}
