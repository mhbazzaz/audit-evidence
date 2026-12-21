import { describe, expect, it } from 'vitest';
import { adapterByCode, checksumPayload, fixtureCatalog } from '../src/collection/adapters';
import { evaluateBackup, evaluatePrivilegedMfa, findingKey } from '../src/domain/monitoring';

describe('M3 collection and monitoring', () => {
  it('exposes fixture adapters for batches A through D and marks live verification pending', () => {
    const catalog = fixtureCatalog();
    expect(catalog).toHaveLength(18);
    expect(new Set(catalog.map((item) => item.batch))).toEqual(new Set(['A', 'B', 'C', 'D']));
    expect(catalog.every((item) => item.liveVerification === 'pending')).toBe(true);
  });

  it('collects paginated fixture pages and reuses the same checksum', async () => {
    const adapter = adapterByCode('active-directory')!;
    const first = await adapter.collect({ fixtureMode: true, destinations: ['fixture://local'], credentialRef: 'secret/ad' }, null);
    expect(first.records).toHaveLength(1);
    expect(first.complete).toBe(false);
    const second = await adapter.collect({ fixtureMode: true, destinations: ['fixture://local'], credentialRef: 'secret/ad' }, first.nextCursor);
    expect(second.complete).toBe(true);
    expect(checksumPayload(first.records[0].payload)).toBe(checksumPayload(first.records[0].payload));
  });

  it('fails closed for live collection', async () => {
    const adapter = adapterByCode('keycloak')!;
    await expect(adapter.collect({ fixtureMode: false, destinations: ['https://idp.example'], credentialRef: 'secret/kc' }, null)).rejects.toThrow(
      'Live collection is unavailable',
    );
  });

  it('treats missing monitoring inputs as unknown and identical failures as one finding key', () => {
    expect(evaluatePrivilegedMfa(null).result).toBe('UNKNOWN');
    expect(evaluateBackup({ criticalSucceeded: false }).result).toBe('FAIL');
    expect(findingKey('c1', 'r1', 'org')).toBe(findingKey('c1', 'r1', 'org'));
  });
});
