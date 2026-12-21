import { describe, expect, it } from 'vitest';
import { weightedMean, deterministicScores } from '../src/domain/quality';
import { addBusinessHours, isOverdue } from '../src/domain/sla';

describe('M1 quality, SLA and request rules', () => {
  it('computes the roadmap weighted mean of 83 from 95, 75, 90, 85 and 70', () => {
    const result = weightedMean(
      { relevance: 20, completeness: 20, freshness: 20, authenticity: 20, coverage: 20 },
      {
        relevance: { score: 95, reason: 'r' },
        completeness: { score: 75, reason: 'c' },
        freshness: { score: 90, reason: 'f' },
        authenticity: { score: 85, reason: 'a' },
        coverage: { score: 70, reason: 'v' },
      },
    );
    expect(result.complete).toBe(true);
    expect(result.mean).toBe(83);
  });

  it('marks a missing required dimension incomplete', () => {
    const scores = deterministicScores({
      hasDocuments: false,
      readyDocuments: false,
      mappedControls: 0,
      expired: false,
      pinned: false,
    });
    const result = weightedMean(
      { relevance: 20, completeness: 20, freshness: 20, authenticity: 20, coverage: 20 },
      { ...scores, coverage: { score: null, reason: 'missing' } },
    );
    expect(result.complete).toBe(false);
    expect(result.mean).toBeNull();
  });

  it('skips weekends and holidays when adding business hours', () => {
    const start = new Date('2026-03-19T08:00:00'); // Thursday
    const due = addBusinessHours(start, 8, [4, 5], ['2026-03-21']);
    expect(due.getDay()).not.toBe(4);
    expect(due.getDay()).not.toBe(5);
  });

  it('derives overdue separately from accepted status', () => {
    expect(isOverdue(new Date('2020-01-01'), 'IN_PROGRESS')).toBe(true);
    expect(isOverdue(new Date('2020-01-01'), 'ACCEPTED')).toBe(false);
  });
});
