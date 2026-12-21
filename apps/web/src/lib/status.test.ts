import { describe, expect, it } from 'vitest';
import { statusLabel, statusTone } from './status';

describe('status helpers', () => {
  it('renders readable labels and tones', () => {
    expect(statusLabel('UNDER_REVIEW')).toBe('Under Review');
    expect(statusTone('APPROVED')).toBe('ok');
    expect(statusTone('REJECTED')).toBe('danger');
    expect(statusTone('UNDER_REVIEW')).toBe('pending');
  });
});
