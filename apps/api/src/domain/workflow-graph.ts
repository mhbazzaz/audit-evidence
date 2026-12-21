export type WorkflowStep = {
  id: string;
  type: 'start' | 'task' | 'branch' | 'parallel' | 'join' | 'timer' | 'escalation' | 'end';
  next?: string[];
  assignee?: string;
};

export type WorkflowGraph = { steps: WorkflowStep[] };

const ALLOWED = new Set(['start', 'task', 'branch', 'parallel', 'join', 'timer', 'escalation', 'end']);

export function validateGraph(graph: WorkflowGraph) {
  const errors: string[] = [];
  if (!graph?.steps?.length) return ['Graph has no steps'];
  const ids = new Set(graph.steps.map((step) => step.id));
  if (ids.size !== graph.steps.length) errors.push('Step identifiers must be unique');
  const starts = graph.steps.filter((step) => step.type === 'start');
  const ends = graph.steps.filter((step) => step.type === 'end');
  if (starts.length !== 1) errors.push('Graph needs exactly one start');
  if (!ends.length) errors.push('Graph needs a terminal step');
  for (const step of graph.steps) {
    if (!ALLOWED.has(step.type)) errors.push(`Unsupported step ${step.type}`);
    if (step.type === 'task' && !step.assignee) errors.push(`Task ${step.id} has no assignee`);
    for (const next of step.next ?? []) {
      if (!ids.has(next)) errors.push(`Step ${step.id} points to missing ${next}`);
    }
  }
  const reachable = new Set<string>();
  const walk = (id: string, path: string[]) => {
    if (path.includes(id)) {
      errors.push('Unbounded cycle detected');
      return;
    }
    if (reachable.has(id)) return;
    reachable.add(id);
    const step = graph.steps.find((item) => item.id === id);
    for (const next of step?.next ?? []) walk(next, [...path, id]);
  };
  if (starts[0]) walk(starts[0].id, []);
  for (const step of graph.steps) {
    if (!reachable.has(step.id)) errors.push(`Unreachable step ${step.id}`);
  }
  const joins = graph.steps.filter((step) => step.type === 'join');
  for (const join of joins) {
    const incoming = graph.steps.filter((step) => (step.next ?? []).includes(join.id));
    if (incoming.length < 2) errors.push(`Join ${join.id} cannot finish`);
  }
  return errors;
}

export function sampleIds(population: string[], size: number, seed: string) {
  const items = [...population];
  let state = 0;
  for (let i = 0; i < seed.length; i += 1) state = (state * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = items.length - 1; i > 0; i -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, Math.min(size, items.length));
}
