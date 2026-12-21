import { describe, expect, it } from 'vitest';
import { scoreLikelihoodImpact } from '../src/domain/risk';
import { sampleIds, validateGraph } from '../src/domain/workflow-graph';

describe('M4 risk, workflow and planning', () => {
  it('scores inherent 4x5 as 20 and residual 2x5 as 10', () => {
    expect(scoreLikelihoodImpact(4, 5)).toBe(20);
    expect(scoreLikelihoodImpact(2, 5)).toBe(10);
  });

  it('rejects an invalid workflow graph and accepts a simple published path', () => {
    expect(validateGraph({ steps: [{ id: 't1', type: 'task' }] }).length).toBeGreaterThan(0);
    expect(
      validateGraph({
        steps: [
          { id: 's', type: 'start', next: ['t'] },
          { id: 't', type: 'task', assignee: 'reviewer', next: ['e'] },
          { id: 'e', type: 'end' },
        ],
      }),
    ).toEqual([]);
  });

  it('reproduces a seeded sample', () => {
    const population = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(sampleIds(population, 3, 'seed-1')).toEqual(sampleIds(population, 3, 'seed-1'));
    expect(sampleIds(population, 3, 'seed-1')).not.toEqual(sampleIds(population, 3, 'seed-2'));
  });
});
