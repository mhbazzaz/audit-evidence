import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { formatJalali, normalizeDigits, parseBusinessDate } from '../src/domain/calendar';
import { startOfLocalDay } from '../src/common/dates';
import { assertIndependentReview } from '../src/access/sod';
import { IdempotencyService } from '../src/events/idempotency.service';
import { ScopeService } from '../src/access/scope.service';

describe('M0 remaining calendar, SoD, scopes and idempotency', () => {
  it('normalizes Persian digits and converts Nowruz and a Jalali leap day', () => {
    expect(normalizeDigits('۱۴۰۵/۰۱/۰۱')).toBe('1405/01/01');
    expect(parseBusinessDate('1405-01-01')).toBe('2026-03-21');
    expect(parseBusinessDate('۱۴۰۳-۱۲-۳۰')).toBe('2025-03-20');
    expect(formatJalali('2026-03-21')).toBe('1405-01-01');
    expect(startOfLocalDay('1405-01-01').getFullYear()).toBe(2026);
  });

  it('rejects a reviewer approving their own submission', async () => {
    const prisma = { approvalSubstitute: { findFirst: vi.fn().mockResolvedValue(null) } };
    await expect(
      assertIndependentReview(prisma as never, { id: 'owner', organizationId: 'org' } as never, {
        ownerId: 'owner',
        submittedById: 'owner',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a recorded substitute during the approved window', async () => {
    const prisma = { approvalSubstitute: { findFirst: vi.fn().mockResolvedValue({ id: 'sub' }) } };
    await expect(
      assertIndependentReview(prisma as never, { id: 'standin', organizationId: 'org' } as never, {
        ownerId: 'owner',
        submittedById: 'owner',
      }),
    ).resolves.toBeUndefined();
  });

  it('replays an identical idempotent command and rejects a changed body', async () => {
    const records = new Map<string, { digest: string; response: unknown }>();
    const prisma = {
      $transaction: (fn: (tx: unknown) => unknown) => fn(prisma),
      idempotencyRecord: {
        createMany: async ({ data: [row] }: { data: Array<{ key: string; digest: string; response: unknown }> }) => {
          if (records.has(row.key)) return { count: 0 };
          records.set(row.key, row);
          return { count: 1 };
        },
        findUniqueOrThrow: async () => records.get('k1'),
        update: async ({ data }: { data: { response: unknown } }) => Object.assign(records.get('k1')!, data),
      },
    };
    const service = new IdempotencyService(prisma as never);
    const first = await service.replayOrStore('org', 'k1', { action: 'submit' }, async () => ({ ok: true }));
    const second = await service.replayOrStore('org', 'k1', { action: 'submit' }, async () => ({ ok: false }));
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    await expect(service.replayOrStore('org', 'k1', { action: 'approve' }, async () => ({ ok: true }))).rejects.toThrow(
      'different body',
    );
  });

  it('keeps unit-scoped users inside membership and delegated units', async () => {
    const prisma = {
      user: {
        findFirst: async () => ({
          id: 'owner',
          organizationId: 'org',
          clearanceRank: 30,
          primaryUnitId: 'unit-a',
          memberships: [{ unitId: 'unit-a' }],
          roles: [{ role: { name: 'Evidence Owner' } }],
        }),
      },
      delegatedScope: { findMany: async () => [{ unitId: 'unit-b' }] },
      organizationUnit: {
        findMany: async () => [
          { id: 'unit-a', parentId: null },
          { id: 'unit-b', parentId: null },
          { id: 'unit-c', parentId: 'unit-a' },
        ],
      },
    };
    const scope = await new ScopeService(prisma as never).resolve({
      id: 'owner',
      organizationId: 'org',
      permissions: ['evidence.read'],
      roles: ['Evidence Owner'],
    } as never);
    expect(scope.orgWide).toBe(false);
    expect(scope.unitIds.sort()).toEqual(['unit-a', 'unit-b', 'unit-c']);
    expect(scope.clearanceRank).toBe(30);
  });
});
