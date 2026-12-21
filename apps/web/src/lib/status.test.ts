import { describe, expect, it } from 'vitest';
import { statusTone } from './status';

describe('status helpers', () => {
  it('maps record states to chip tones', () => {
    expect(statusTone('APPROVED')).toBe('ok');
    expect(statusTone('REJECTED')).toBe('danger');
    expect(statusTone('UNDER_REVIEW')).toBe('pending');
  });
});
