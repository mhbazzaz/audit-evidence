import { describe, expect, it } from 'vitest';
import { detectCycle, distinctCovered, mappingClosesGap } from '../src/domain/mapping';
import { FRAMEWORK_FIXTURES } from '../src/domain/framework-fixtures';

describe('M2 common controls and mappings', () => {
  it('lets a full approved applicable mapping close a gap and keeps partial mappings open', () => {
    expect(
      mappingClosesGap({
        id: '1',
        targetControlId: 'c1',
        strength: 'FULL',
        status: 'APPROVED',
        applicability: 'APPLICABLE',
      }),
    ).toBe(true);
    expect(
      mappingClosesGap({
        id: '2',
        targetControlId: 'c1',
        strength: 'PARTIAL',
        status: 'APPROVED',
        applicability: 'APPLICABLE',
      }),
    ).toBe(false);
  });

  it('counts a control once when native and inherited coverage overlap', () => {
    expect(distinctCovered(['a', 'b'], ['b', 'c']).size).toBe(3);
  });

  it('detects circular inference', () => {
    expect(detectCycle([{ from: 'b', to: 'a' }], 'a', 'b')).toBe(true);
    expect(detectCycle([{ from: 'a', to: 'b' }], 'c', 'd')).toBe(false);
  });

  it('ships synthetic fixtures instead of invented official mappings', () => {
    expect(FRAMEWORK_FIXTURES.length).toBeGreaterThanOrEqual(12);
    expect(FRAMEWORK_FIXTURES.every((item) => item.provenance.includes('Synthetic'))).toBe(true);
    expect(FRAMEWORK_FIXTURES.some((item) => item.code === 'AFTA')).toBe(true);
    expect(FRAMEWORK_FIXTURES.some((item) => item.code === 'CBI-BANK')).toBe(true);
  });
});
