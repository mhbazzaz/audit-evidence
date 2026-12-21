import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, sign } from 'crypto';
import { comparableFormulas, percentagePoints, suppressCohort } from '../src/domain/benchmark';
import { entitlementActive, verifyEntitlement } from '../src/domain/license';

describe('M6 benchmarks and licensing', () => {
  it('reports movement from 70 to 80 as +10 percentage points', () => {
    expect(percentagePoints(80, 70)).toBe(10);
  });

  it('suppresses a small cohort and keeps missing observations empty', () => {
    expect(suppressCohort(3, 5)).toBe(true);
    expect(percentagePoints(null, 70)).toBeNull();
    expect(comparableFormulas('readiness-v1', 'readiness-v2', false)).toBe(false);
  });

  it('verifies a signed entitlement and keeps a grace window', () => {
    const pair = generateKeyPairSync('ed25519');
    const payload = { installationId: 'demo', features: ['benchmarks'], validUntil: '2026-01-01T00:00:00.000Z' };
    const signature = sign(null, Buffer.from(JSON.stringify(payload)), pair.privateKey).toString('base64');
    expect(verifyEntitlement(payload, signature, pair.publicKey.export({ type: 'spki', format: 'pem' }).toString())).toBe(true);
    expect(entitlementActive(new Date('2026-01-01T00:00:00.000Z'), new Date('2026-01-10T00:00:00.000Z'))).toBe('GRACE');
    expect(entitlementActive(new Date('2026-01-01T00:00:00.000Z'), new Date('2026-02-01T00:00:00.000Z'))).toBe('EXPIRED');
  });
});
