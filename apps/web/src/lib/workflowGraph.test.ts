import { describe, expect, it } from 'vitest';
import { emptyLanes, graphToLanes, lanesToGraph } from './workflowGraph';

describe('workflow designer graph', () => {
  it('keeps a linear approval order', () => {
    const graph = lanesToGraph([
      { kind: 'task', id: 'lane-0', assignee: 'Audit Manager' },
      { kind: 'task', id: 'lane-1', assignee: 'Reviewer' },
    ]);
    expect(graph.steps.map((step) => step.assignee).filter(Boolean)).toEqual(['Audit Manager', 'Reviewer']);
    expect(graphToLanes(graph)?.map((lane) => (lane.kind === 'task' ? lane.assignee : ''))).toEqual([
      'Audit Manager',
      'Reviewer',
    ]);
  });

  it('round-trips a parallel approval pair', () => {
    const lanes = [
      {
        kind: 'parallel' as const,
        id: 'pair-1',
        left: { id: 'left-1', assignee: 'Reviewer' },
        right: { id: 'right-1', assignee: 'Audit Manager' },
      },
    ];
    const graph = lanesToGraph(lanes);
    expect(graph.steps.find((step) => step.id === 'start')?.next).toEqual(['left-1', 'right-1']);
    expect(graphToLanes(graph)?.[0]).toMatchObject({ kind: 'parallel' });
    const again = lanesToGraph(graphToLanes(graph) ?? []);
    expect(again.steps.filter((step) => step.type === 'join').map((step) => step.id)).toEqual(
      graph.steps.filter((step) => step.type === 'join').map((step) => step.id),
    );
  });

  it('starts from a single reviewer', () => {
    expect(emptyLanes()).toHaveLength(1);
  });

  it('reads a linear graph whose end step is not named end', () => {
    const lanes = graphToLanes({
      steps: [
        { id: 's', type: 'start', next: ['t'] },
        { id: 't', type: 'task', assignee: 'reviewer', next: ['e'] },
        { id: 'e', type: 'end' },
      ],
    });
    expect(lanes).toEqual([{ kind: 'task', id: 't', assignee: 'reviewer' }]);
  });
});
