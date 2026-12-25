import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { emptyLanes, type DesignerLane } from '../lib/workflowGraph';

type GraphNode = {
  id: string;
  kind: 'start' | 'end' | 'task' | 'join' | 'branch';
  laneIndex?: number;
  branch?: 'left' | 'right';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

type GraphEdge = { from: string; to: string };
type DropSlot = { id: string; at: number; x: number; y: number };

const CANVAS_W = 560;
const NODE_W = 188;
const NODE_H = 48;
const BRANCH_W = 156;
const JOIN = 18;
const GAP = 34;
const CX = CANVAS_W / 2;

function moveLane(lanes: DesignerLane[], from: number, to: number) {
  if (to < 0 || to >= lanes.length || from === to) return lanes;
  const next = lanes.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

function insertLane(lanes: DesignerLane[], index: number, lane: DesignerLane) {
  const next = lanes.slice();
  next.splice(Math.max(0, Math.min(index, next.length)), 0, lane);
  return next;
}

function layoutGraph(
  lanes: DesignerLane[],
  labels: {
    start: string;
    end: string;
    approval: string;
    first: string;
    second: string;
  },
) {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const slots: DropSlot[] = [];
  let y = 18;
  nodes.push({
    id: 'start',
    kind: 'start',
    label: labels.start,
    x: CX - NODE_W / 2,
    y,
    w: NODE_W,
    h: NODE_H,
  });
  let previous = ['start'];
  y += NODE_H;
  slots.push({ id: 'slot-0', at: 0, x: CX, y: y + GAP / 2 });
  y += GAP;

  lanes.forEach((lane, index) => {
    if (lane.kind === 'task') {
      const id = `task-${lane.id}`;
      nodes.push({
        id,
        kind: 'task',
        laneIndex: index,
        label: lane.assignee || labels.approval,
        x: CX - NODE_W / 2,
        y,
        w: NODE_W,
        h: NODE_H,
      });
      previous.forEach((from) => edges.push({ from, to: id }));
      previous = [id];
      y += NODE_H;
    } else {
      const leftId = `left-${lane.id}`;
      const rightId = `right-${lane.id}`;
      const joinId = `join-${lane.id}`;
      nodes.push({
        id: leftId,
        kind: 'branch',
        laneIndex: index,
        branch: 'left',
        label: lane.left.assignee || labels.first,
        x: CX - BRANCH_W - 18,
        y,
        w: BRANCH_W,
        h: NODE_H,
      });
      nodes.push({
        id: rightId,
        kind: 'branch',
        laneIndex: index,
        branch: 'right',
        label: lane.right.assignee || labels.second,
        x: CX + 18,
        y,
        w: BRANCH_W,
        h: NODE_H,
      });
      previous.forEach((from) => {
        edges.push({ from, to: leftId });
        edges.push({ from, to: rightId });
      });
      y += NODE_H + 16;
      nodes.push({
        id: joinId,
        kind: 'join',
        laneIndex: index,
        label: '',
        x: CX - JOIN / 2,
        y,
        w: JOIN,
        h: JOIN,
      });
      edges.push({ from: leftId, to: joinId });
      edges.push({ from: rightId, to: joinId });
      previous = [joinId];
      y += JOIN;
    }
    slots.push({ id: `slot-${index + 1}`, at: index + 1, x: CX, y: y + GAP / 2 });
    y += GAP;
  });

  nodes.push({
    id: 'end',
    kind: 'end',
    label: labels.end,
    x: CX - NODE_W / 2,
    y,
    w: NODE_W,
    h: NODE_H,
  });
  previous.forEach((from) => edges.push({ from, to: 'end' }));
  return { nodes, edges, slots, height: y + NODE_H + 18 };
}

function edgePath(from: GraphNode, to: GraphNode) {
  const x1 = from.x + from.w / 2;
  const y1 = from.y + from.h;
  const x2 = to.x + to.w / 2;
  const y2 = to.y;
  const mid = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`;
}

export function WorkflowDesigner({
  lanes,
  onChange,
  roles = [],
}: {
  lanes: DesignerLane[];
  onChange: (lanes: DesignerLane[]) => void;
  roles?: string[];
}) {
  const { t } = useI18n();
  const [selected, setSelected] = useState(0);
  const [selectedBranch, setSelectedBranch] = useState<'left' | 'right' | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const seq = useRef(0);
  const roleField = useRef<HTMLInputElement>(null);
  const current = lanes[selected] ?? lanes[0];
  const roleOptions = [
    ...new Set(
      [
        ...roles,
        'Administrator',
        'Audit Manager',
        'Reviewer',
        'Evidence Owner',
        'Viewer',
        ...lanes.flatMap((lane) => (lane.kind === 'task' ? [lane.assignee] : [lane.left.assignee, lane.right.assignee])),
      ].filter(Boolean),
    ),
  ];
  const graph = useMemo(
    () =>
      layoutGraph(lanes, {
        start: t('workflowStart'),
        end: t('workflowEnd'),
        approval: t('approvalStep'),
        first: t('firstBranch'),
        second: t('secondBranch'),
      }),
    [lanes, t],
  );
  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);

  function nextId(prefix: string) {
    seq.current += 1;
    return `${prefix}-${seq.current}`;
  }

  function updateLane(index: number, lane: DesignerLane) {
    onChange(lanes.map((item, i) => (i === index ? lane : item)));
  }

  function addTask(at = lanes.length) {
    onChange(insertLane(lanes, at, { kind: 'task', id: nextId('lane'), assignee: '' }));
    setSelected(at);
    setSelectedBranch(null);
    queueMicrotask(() => roleField.current?.focus());
  }

  function addParallel(at = lanes.length) {
    const stamp = nextId('pair');
    onChange(
      insertLane(lanes, at, {
        kind: 'parallel',
        id: stamp,
        left: { id: `${stamp}-left`, assignee: '' },
        right: { id: `${stamp}-right`, assignee: '' },
      }),
    );
    setSelected(at);
    setSelectedBranch('left');
    queueMicrotask(() => roleField.current?.focus());
  }

  function onDrop(event: DragEvent<HTMLElement>, at?: number, targetLane?: number) {
    event.preventDefault();
    event.stopPropagation();
    const piece = event.dataTransfer.getData('text/workflow-piece');
    const dragged = event.dataTransfer.getData('text/workflow-lane');
    const from = dragged === '' ? dragIndex : Number(dragged);
    if (piece === 'task') addTask(at ?? lanes.length);
    else if (piece === 'parallel') addParallel(at ?? lanes.length);
    else if (from != null && Number.isFinite(from) && targetLane != null) {
      onChange(moveLane(lanes, from, targetLane));
      setSelected(targetLane);
    } else if (from != null && Number.isFinite(from) && at != null) {
      const nextIndex = from < at ? at - 1 : at;
      onChange(moveLane(lanes, from, nextIndex));
      setSelected(nextIndex);
    }
    setDragIndex(null);
  }

  return (
    <div className="workflow-designer">
      <div className="workflow-palette">
        <strong>{t('workflowPieces')}</strong>
        <button
          className="btn"
          type="button"
          draggable
          onDragStart={(event) => event.dataTransfer.setData('text/workflow-piece', 'task')}
          onClick={() => addTask()}
        >
          <Plus size={16} />
          {t('addStep')}
        </button>
        <button
          className="btn"
          type="button"
          draggable
          onDragStart={(event) => event.dataTransfer.setData('text/workflow-piece', 'parallel')}
          onClick={() => addParallel()}
        >
          {t('parallelApproval')}
        </button>
        <p>{t('workflowDragHint')}</p>
      </div>
      <div
        className="workflow-canvas workflow-graph"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => onDrop(event)}
      >
        <div className="workflow-graph-stage" style={{ height: graph.height }}>
          <svg className="workflow-edges" viewBox={`0 0 ${CANVAS_W} ${graph.height}`} aria-hidden="true">
            {graph.edges.map((edge) => {
              const from = byId.get(edge.from);
              const to = byId.get(edge.to);
              if (!from || !to) return null;
              return <path key={`${edge.from}-${edge.to}`} d={edgePath(from, to)} />;
            })}
          </svg>
          {graph.slots.map((slot) => (
            <div
              key={slot.id}
              className="workflow-slot"
              style={{ left: `${(slot.x / CANVAS_W) * 100}%`, top: slot.y }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDrop(event, slot.at)}
            />
          ))}
          {graph.nodes.map((node) => {
            const selectedNode =
              node.laneIndex === selected &&
              (node.kind !== 'branch' || selectedBranch == null || node.branch === selectedBranch);
            const interactive = node.laneIndex != null;
            return (
              <button
                key={node.id}
                type="button"
                className={`workflow-node workflow-node-${node.kind}`}
                draggable={interactive}
                aria-pressed={interactive ? selectedNode : undefined}
                aria-label={node.kind === 'join' ? t('parallelApproval') : undefined}
                style={{
                  left: `${(node.x / CANVAS_W) * 100}%`,
                  top: node.y,
                  width: `${(node.w / CANVAS_W) * 100}%`,
                  height: node.h,
                }}
                tabIndex={interactive ? 0 : -1}
                onDragStart={(event) => {
                  if (node.laneIndex == null) return;
                  event.dataTransfer.setData('text/workflow-lane', String(node.laneIndex));
                  event.dataTransfer.effectAllowed = 'move';
                  setDragIndex(node.laneIndex);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDrop(event, node.laneIndex, node.laneIndex)}
                onClick={() => {
                  if (node.laneIndex == null) return;
                  setSelected(node.laneIndex);
                  setSelectedBranch(node.branch ?? null);
                  queueMicrotask(() => roleField.current?.focus());
                }}
              >
                {node.kind === 'join' ? <span className="workflow-join-mark" /> : node.label}
              </button>
            );
          })}
        </div>
        {lanes.map((lane) =>
          lane.kind === 'task' ? (
            <input key={lane.id} type="hidden" name="role" value={lane.assignee} />
          ) : (
            <span key={lane.id}>
              <input type="hidden" name="role" value={lane.left.assignee} />
              <input type="hidden" name="role" value={lane.right.assignee} />
            </span>
          ),
        )}
      </div>
      <div className="workflow-inspector">
        <strong>{t('selectedStep')}</strong>
        {current?.kind === 'task' ? (
          <label>
            {t('approverRole')}
            <input
              ref={roleField}
              className="field"
              list="workflow-role-options"
              aria-label={t('roleN', { n: selected + 1 })}
              placeholder={t('chooseRole')}
              value={current.assignee}
              required
              onChange={(event) => updateLane(selected, { ...current, assignee: event.target.value })}
            />
          </label>
        ) : current?.kind === 'parallel' ? (
          <>
            <label>
              {t('firstBranch')}
              <input
                ref={selectedBranch !== 'right' ? roleField : undefined}
                className="field"
                list="workflow-role-options"
                aria-label={t('roleN', { n: selected + 1 })}
                placeholder={t('chooseRole')}
                value={current.left.assignee}
                required
                onChange={(event) =>
                  updateLane(selected, { ...current, left: { ...current.left, assignee: event.target.value } })
                }
              />
            </label>
            <label>
              {t('secondBranch')}
              <input
                ref={selectedBranch === 'right' ? roleField : undefined}
                className="field"
                list="workflow-role-options"
                placeholder={t('chooseRole')}
                value={current.right.assignee}
                required
                onChange={(event) =>
                  updateLane(selected, { ...current, right: { ...current.right, assignee: event.target.value } })
                }
              />
            </label>
          </>
        ) : null}
        <datalist id="workflow-role-options">
          {roleOptions.map((role) => (
            <option key={role} value={role} />
          ))}
        </datalist>
        <div className="workflow-inspector-actions">
          <button
            type="button"
            aria-label={t('moveUp')}
            disabled={selected <= 0}
            onClick={() => {
              onChange(moveLane(lanes, selected, selected - 1));
              setSelected(selected - 1);
              setSelectedBranch(null);
            }}
          >
            <ArrowUp size={16} />
            {t('moveUp')}
          </button>
          <button
            type="button"
            aria-label={t('moveDown')}
            disabled={selected >= lanes.length - 1}
            onClick={() => {
              onChange(moveLane(lanes, selected, selected + 1));
              setSelected(selected + 1);
              setSelectedBranch(null);
            }}
          >
            <ArrowDown size={16} />
            {t('moveDown')}
          </button>
          <button
            type="button"
            aria-label={t('removeStep')}
            disabled={lanes.length === 1}
            onClick={() => {
              const next = lanes.filter((_, index) => index !== selected);
              onChange(next.length ? next : emptyLanes());
              setSelected(Math.max(0, selected - 1));
              setSelectedBranch(null);
            }}
          >
            <Trash2 size={16} />
            {t('removeStep')}
          </button>
        </div>
      </div>
    </div>
  );
}

