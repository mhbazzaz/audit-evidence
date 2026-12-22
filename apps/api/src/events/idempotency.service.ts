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
    run: (tx?: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!key) return run();
    const digest = this.digest(body);
    return this.prisma.$transaction(async tx => {
      const where = { organizationId_key: { organizationId, key } };
      // The unique key serializes concurrent callers. Rollback releases the reservation.
      const claim = await tx.idempotencyRecord.createMany({
        data: [{ organizationId, key, digest, response: Prisma.JsonNull }],
        skipDuplicates: true,
      });
      if (!claim.count) {
        const existing = await tx.idempotencyRecord.findUniqueOrThrow({ where });
        if (existing.digest !== digest) throw new ConflictException('Idempotency key reused with a different body');
        return existing.response as T;
      }
      const result = await run(tx);
      await tx.idempotencyRecord.update({ where, data: { response: result as Prisma.InputJsonValue } });
      return result;
    });
  }
}
