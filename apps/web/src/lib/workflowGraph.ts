export type WorkflowStep = {
  id: string;
  type: 'start' | 'task' | 'branch' | 'parallel' | 'join' | 'timer' | 'escalation' | 'end';
  next?: string[];
  assignee?: string;
};

export type WorkflowGraph = { steps: WorkflowStep[] };

export type DesignerTask = { id: string; assignee: string };

export type DesignerLane =
  | { kind: 'task'; id: string; assignee: string }
  | { kind: 'parallel'; id: string; left: DesignerTask; right: DesignerTask };

export function emptyLanes(): DesignerLane[] {
  return [{ kind: 'task', id: 'lane-0', assignee: 'Reviewer' }];
}

export function lanesToGraph(lanes: DesignerLane[]): WorkflowGraph {
  const steps: WorkflowStep[] = [{ id: 'start', type: 'start', next: [] }];
  let previous = ['start'];
  let taskIndex = 0;
  const link = (fromIds: string[], toIds: string[]) => {
    for (const id of fromIds) {
      const step = steps.find((item) => item.id === id);
      if (step) step.next = toIds;
    }
  };
  for (const lane of lanes) {
    if (lane.kind === 'task') {
      const id = `review${taskIndex}`;
      taskIndex += 1;
      link(previous, [id]);
      steps.push({ id, type: 'task', assignee: lane.assignee.trim(), next: [] });
      previous = [id];
    } else {
      const joinId = lane.id.endsWith('-join') ? lane.id : `${lane.id}-join`;
      link(previous, [lane.left.id, lane.right.id]);
      steps.push({ id: lane.left.id, type: 'task', assignee: lane.left.assignee.trim(), next: [joinId] });
      steps.push({ id: lane.right.id, type: 'task', assignee: lane.right.assignee.trim(), next: [joinId] });
      steps.push({ id: joinId, type: 'join', next: [] });
      previous = [joinId];
    }
  }
  link(previous, ['end']);
  steps.push({ id: 'end', type: 'end' });
  return { steps };
}

export function graphToLanes(graph: WorkflowGraph | null | undefined): DesignerLane[] | null {
  if (!graph?.steps?.length) return emptyLanes();
  const byId = new Map(graph.steps.map((step) => [step.id, step]));
  const start = graph.steps.find((step) => step.type === 'start');
  if (!start) return null;
  const lanes: DesignerLane[] = [];
  let cursor = start.next?.[0];
  const seen = new Set<string>();
  while (cursor && cursor !== 'end') {
    if (seen.has(cursor)) return null;
    seen.add(cursor);
    const step = byId.get(cursor);
    if (!step) return null;
    if (step.type === 'end') break;
    const parent = byId.get(previousId(graph, step.id));
    if (step.type === 'task' && (parent?.next?.length ?? 0) === 1) {
      lanes.push({ kind: 'task', id: step.id, assignee: step.assignee ?? '' });
      cursor = step.next?.[0];
      continue;
    }
    if (step.type === 'task' && (parent?.next?.length ?? 0) === 2) {
      const siblingId = (parent?.next ?? []).find((id) => id !== step.id);
      const sibling = siblingId ? byId.get(siblingId) : undefined;
      const joinId = step.next?.[0];
      const join = joinId ? byId.get(joinId) : undefined;
      if (!sibling || sibling.type !== 'task' || join?.type !== 'join' || sibling.next?.[0] !== joinId) return null;
      lanes.push({
        kind: 'parallel',
        id: joinId ?? `join-${lanes.length}`,
        left: { id: step.id, assignee: step.assignee ?? '' },
        right: { id: sibling.id, assignee: sibling.assignee ?? '' },
      });
      seen.add(sibling.id);
      seen.add(join.id);
      cursor = join.next?.[0];
      continue;
    }
    return null;
  }
  return lanes.length ? lanes : emptyLanes();
}

function previousId(graph: WorkflowGraph, id: string) {
  return graph.steps.find((step) => step.next?.includes(id))?.id ?? '';
}

export function sequentialAssignees(lanes: DesignerLane[]) {
  return lanes.flatMap((lane) => (lane.kind === 'task' ? [lane.assignee] : [lane.left.assignee, lane.right.assignee]));
}
