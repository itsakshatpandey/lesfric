import { ArrowUpRight, Maximize, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { dueIn } from '../../../../shared/lib/dates';
import { cx } from '../../../../shared/lib/cx';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { GoalTree } from '../api/commit-api';
import {
  collapsedIds,
  compactMetrics,
  edgePath,
  fullMetrics,
  layoutTree,
  pathToRoot,
  subtreeIds,
  type LaidOutNode,
} from '../domain/tree-layout';
import { hours, summarise } from '../domain/summary';
import { useTaskTotals, useToday } from '../hooks/queries';
import { useAnimatedPositions } from '../hooks/use-animated-positions';
import s from './tree.module.css';

interface Actions {
  onAdd: (goal: GoalTree) => void;
  onEdit: (goal: GoalTree) => void;
  onDelete: (goal: GoalTree) => void;
  onMove: (goal: GoalTree, newParent: GoalTree) => void;
}

interface Props {
  root: GoalTree;
  onOpen: (goal: GoalTree) => void;
  /** Leave out for a compact, read-only tree. */
  actions?: Actions;
}

interface View {
  x: number;
  y: number;
  k: number;
}

interface Drag {
  node: LaidOutNode;
  blocked: Set<string>;
  /** Pointer position relative to the canvas. */
  x: number;
  y: number;
  over: string | null;
}

type Gesture =
  | { kind: 'pan'; startX: number; startY: number; view: View }
  | { kind: 'node'; startX: number; startY: number; node: LaidOutNode; touch: boolean };

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 1.8;
const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

export function TreeCanvas({ root, onOpen, actions }: Props) {
  const compact = !actions;
  const m = compact ? compactMetrics : fullMetrics;
  const today = useToday();
  const totals = useTaskTotals();
  const unsaved = useUnsaved();
  /** Time given to a goal and everything below it. */
  const minutesOf = (goal: GoalTree) =>
    summarise(goal).taskIds.reduce((sum, id) => sum + (totals.data?.get(id) ?? 0), 0);
  const treeMinutes = minutesOf(root);
  const ref = useRef<HTMLDivElement>(null);
  // Goals the user has opened or closed, against what the tree does by itself.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const collapsed = useMemo(() => collapsedIds(root, toggled), [root, toggled]);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [hovered, setHovered] = useState<string | null>(null);
  // Touch equivalent of hover: the last node tapped shows its toolbar.
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [panning, setPanning] = useState(false);
  const gesture = useRef<Gesture | null>(null);

  const layout = useMemo(() => layoutTree(root, collapsed, m), [root, collapsed, m]);
  const positions = useAnimatedPositions(layout.nodes);
  const lit = useMemo(() => pathToRoot(layout.nodes, hovered), [layout.nodes, hovered]);

  const bounds = useRef(layout.bounds);
  useLayoutEffect(() => {
    bounds.current = layout.bounds;
  });

  /** Puts the root at the top centre, zoomed out as far as needed for the whole tree to fit. */
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const b = bounds.current;
    const top = compact ? 18 : 76;
    const pad = compact ? 16 : 48;
    const half = Math.max(-b.minX, b.maxX);
    const k = clampZoom(
      Math.min(1, (el.clientWidth - pad * 2) / (half * 2), (el.clientHeight - top - pad) / b.maxY),
    );
    setView({ x: el.clientWidth / 2, y: top, k });
  }, [compact]);

  // Fit when a different tree is opened; edits to the current one keep the user's viewport.
  useLayoutEffect(() => {
    fit();
  }, [root.id, fit]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const k = clampZoom(v.k * factor);
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  }, []);

  // React registers wheel listeners as passive, and zooming needs preventDefault.
  useEffect(() => {
    const el = ref.current;
    if (!el || compact) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - box.left, e.clientY - box.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [compact, zoomAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      gesture.current = null;
      setDrag(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  function nodeAt(px: number, py: number): LaidOutNode | null {
    const wx = (px - view.x) / view.k;
    const wy = (py - view.y) / view.k;
    return (
      layout.nodes.find(
        (n) => Math.abs(wx - n.x) <= m.width / 2 && wy >= n.y && wy <= n.y + m.height,
      ) ?? null
    );
  }

  function onPointerDown(e: ReactPointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    const id = target.closest<HTMLElement>('[data-node]')?.dataset.node;
    const node = layout.nodes.find((n) => n.id === id);
    if (node) {
      gesture.current = {
        kind: 'node',
        startX: e.clientX,
        startY: e.clientY,
        node,
        touch: e.pointerType !== 'mouse',
      };
    } else if (!compact) {
      gesture.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, view };
      setPanning(true);
      setSelected(null);
    } else return;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: ReactPointerEvent) {
    const g = gesture.current;
    const el = ref.current;
    if (!g || !el) {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-node]')?.dataset.node;
      setHovered(id ?? null);
      return;
    }
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.kind === 'pan') {
      setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
      return;
    }
    if (!drag && (compact || g.node.id === root.id || Math.hypot(dx, dy) < 5)) return;
    const box = el.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const blocked = drag?.blocked ?? subtreeIds(g.node.goal);
    const hit = nodeAt(x, y);
    const valid = hit && !blocked.has(hit.id) && hit.id !== g.node.parentId;
    setHovered(null);
    setDrag({ node: g.node, blocked, x, y, over: valid ? hit.id : null });
  }

  function onPointerUp() {
    const g = gesture.current;
    gesture.current = null;
    setPanning(false);
    if (drag) {
      const target = layout.nodes.find((n) => n.id === drag.over);
      if (target) actions?.onMove(drag.node.goal, target.goal);
      setDrag(null);
    } else if (g?.kind === 'node') {
      // On touch, the first tap selects the node and the second opens it.
      if (g.touch && selected !== g.node.id) setSelected(g.node.id);
      else onOpen(g.node.goal);
    }
  }

  function toggle(id: string) {
    setToggled((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function dragState(node: LaidOutNode) {
    if (!drag) return undefined;
    if (node.id === drag.node.id) return 'source';
    if (drag.blocked.has(node.id)) return 'blocked';
    if (node.id === drag.over) return 'over';
    return node.id === drag.node.parentId ? undefined : 'target';
  }

  const grid = 24 * view.k;
  return (
    <div
      ref={ref}
      className={cx(s.canvas, compact && s.compact)}
      data-panning={panning || undefined}
      data-dragging={drag ? true : undefined}
      data-testid="tree-canvas"
      style={{
        backgroundSize: `${String(grid)}px ${String(grid)}px`,
        backgroundPosition: `${String(view.x)}px ${String(view.y)}px`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        gesture.current = null;
        setPanning(false);
        setDrag(null);
      }}
      onPointerLeave={() => {
        setHovered(null);
      }}
    >
      <div
        className={s.world}
        style={{
          transform: `translate(${String(view.x)}px, ${String(view.y)}px) scale(${String(view.k)})`,
        }}
      >
        <svg className={s.edges} width="1" height="1">
          {layout.nodes.map((node) => {
            const from = node.parentId ? positions.get(node.parentId) : undefined;
            const to = positions.get(node.id);
            if (!from || !to) return null;
            return (
              <path
                key={node.id}
                className={s.edge}
                data-edge={`${node.parentId ?? ''}>${node.id}`}
                data-lit={lit.has(node.id) || undefined}
                d={edgePath(from, to, m)}
              />
            );
          })}
        </svg>
        {layout.nodes.map((node) => {
          const at = positions.get(node.id);
          if (!at) return null;
          const goal = node.goal;
          const minutes = minutesOf(goal);
          return (
            <div
              key={node.id}
              {...unsaved(node.id)}
              className={s.node}
              data-node={node.id}
              data-name={goal.name}
              data-root={node.id === root.id || undefined}
              data-lit={lit.has(node.id) || undefined}
              data-selected={selected === node.id || undefined}
              data-drag={dragState(node)}
              title={goal.name}
              style={{
                left: at.x - m.width / 2,
                top: at.y,
                width: m.width,
                height: m.height,
                zIndex: hovered === node.id ? 1 : undefined,
              }}
            >
              <div className={s.name}>{goal.name}</div>
              {!compact && (
                <>
                  <div className={s.bar} title="Share of this tree's time">
                    <i
                      style={{
                        width: treeMinutes ? `${String((minutes / treeMinutes) * 100)}%` : 0,
                      }}
                    />
                  </div>
                  <div className={s.meta}>
                    <span>{goal.status}</span>
                    <span>{totals.data ? hours(minutes) : '–'}</span>
                    {goal.effectiveDeadline && (
                      <span data-late={goal.isOverdue || undefined}>
                        {dueIn(goal.effectiveDeadline, today)}
                      </span>
                    )}
                  </div>
                </>
              )}
              {actions && (
                <div className={s.actions}>
                  <button
                    type="button"
                    className={s.action}
                    aria-label={`Open ${goal.name}`}
                    title="Open"
                    onClick={() => {
                      onOpen(goal);
                    }}
                  >
                    <ArrowUpRight size={15} />
                  </button>
                  <button
                    type="button"
                    className={s.action}
                    aria-label={`Add sub-goal to ${goal.name}`}
                    title="Add sub-goal"
                    onClick={() => {
                      // A collapsed parent would hide the goal that is about to appear.
                      if (node.collapsed) toggle(node.id);
                      actions.onAdd(goal);
                    }}
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    type="button"
                    className={s.action}
                    aria-label={`Edit ${goal.name}`}
                    title="Edit"
                    onClick={() => {
                      actions.onEdit(goal);
                    }}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className={s.action}
                    data-danger
                    aria-label={`Delete ${goal.name}`}
                    title="Delete"
                    onClick={() => {
                      actions.onDelete(goal);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
              {goal.children.length > 0 && (
                <button
                  type="button"
                  className={s.toggle}
                  data-collapsed={node.collapsed || undefined}
                  aria-label={`${node.collapsed ? 'Expand' : 'Collapse'} ${goal.name}`}
                  onClick={() => {
                    toggle(node.id);
                  }}
                >
                  {node.collapsed ? `+${String(subtreeIds(goal).size - 1)}` : '–'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {drag && (
        <div className={s.ghost} style={{ left: drag.x + 14, top: drag.y + 14 }}>
          {drag.node.goal.name}
        </div>
      )}
      {!compact && (
        <div
          className={s.controls}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
        >
          <button
            type="button"
            className={s.action}
            aria-label="Zoom out"
            onClick={() => {
              const el = ref.current;
              if (el) zoomAt(1 / 1.25, el.clientWidth / 2, el.clientHeight / 2);
            }}
          >
            <Minus size={15} />
          </button>
          <span className={s.zoom}>{Math.round(view.k * 100)}%</span>
          <button
            type="button"
            className={s.action}
            aria-label="Zoom in"
            onClick={() => {
              const el = ref.current;
              if (el) zoomAt(1.25, el.clientWidth / 2, el.clientHeight / 2);
            }}
          >
            <Plus size={15} />
          </button>
          <button type="button" className={s.action} aria-label="Fit to screen" onClick={fit}>
            <Maximize size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
