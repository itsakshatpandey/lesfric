import type { GoalTreeNodeResponse } from '@lesfric/contracts';
import { hierarchy, tree } from 'd3-hierarchy';

export interface Metrics {
  width: number;
  height: number;
  gapX: number;
  gapY: number;
}

export const fullMetrics: Metrics = { width: 212, height: 86, gapX: 34, gapY: 78 };
export const compactMetrics: Metrics = { width: 128, height: 38, gapX: 16, gapY: 42 };

export interface Point {
  x: number;
  y: number;
}

export interface LaidOutNode extends Point {
  id: string;
  goal: GoalTreeNodeResponse;
  parentId: string | null;
  collapsed: boolean;
}

export interface TreeLayout {
  /** `x` is the horizontal centre of the node and `y` its top edge. The root is at (0, 0). */
  nodes: LaidOutNode[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

/**
 * Tidy tree layout (Reingold–Tilford): every subtree gets the width its descendants need,
 * parents are centred over their children and siblings keep their priority order.
 */
export function layoutTree(
  root: GoalTreeNodeResponse,
  collapsed: ReadonlySet<string>,
  m: Metrics,
): TreeLayout {
  const h = hierarchy(root, (node) => (collapsed.has(node.id) ? [] : node.children));
  const positioned = tree<GoalTreeNodeResponse>()
    .nodeSize([m.width + m.gapX, m.height + m.gapY])
    .separation((a, b) => (a.parent === b.parent ? 1 : 1.12))(h);

  const nodes = positioned.descendants().map((n) => ({
    id: n.data.id,
    goal: n.data,
    parentId: n.parent?.data.id ?? null,
    collapsed: collapsed.has(n.data.id) && n.data.children.length > 0,
    x: n.x,
    y: n.y,
  }));
  const xs = nodes.map((n) => n.x);
  return {
    nodes,
    bounds: {
      minX: Math.min(...xs) - m.width / 2,
      maxX: Math.max(...xs) + m.width / 2,
      minY: 0,
      maxY: Math.max(...nodes.map((n) => n.y)) + m.height,
    },
  };
}

/** A smooth vertical curve from the bottom of the parent to the top of the child. */
export function edgePath(parent: Point, child: Point, m: Metrics): string {
  const y1 = parent.y + m.height;
  const mid = (y1 + child.y) / 2;
  return `M${String(parent.x)},${String(y1)} C${String(parent.x)},${String(mid)} ${String(child.x)},${String(mid)} ${String(child.x)},${String(child.y)}`;
}

/** Ids of `id` and all of its ancestors within the laid-out tree. */
export function pathToRoot(nodes: readonly LaidOutNode[], id: string | null): Set<string> {
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]));
  const out = new Set<string>();
  for (let at = id; at !== null; at = parentOf.get(at) ?? null) out.add(at);
  return out;
}

/** Ids of `node` and everything below it, including collapsed branches. */
export function subtreeIds(node: GoalTreeNodeResponse): Set<string> {
  const out = new Set<string>();
  const visit = (n: GoalTreeNodeResponse) => {
    out.add(n.id);
    n.children.forEach(visit);
  };
  visit(node);
  return out;
}

/** How many levels a tree shows before its branches start out collapsed, the root being the first. */
export const OPEN_DEPTH = 5;

/**
 * The goals whose branches are collapsed: by default those on the last open level or deeper,
 * except where the user has `toggled` one.
 */
export function collapsedIds(
  root: GoalTreeNodeResponse,
  toggled: ReadonlySet<string>,
): Set<string> {
  const out = new Set<string>();
  const visit = (node: GoalTreeNodeResponse, depth: number) => {
    const byDefault = depth >= OPEN_DEPTH && node.children.length > 0;
    if (byDefault !== toggled.has(node.id)) out.add(node.id);
    node.children.forEach((child) => {
      visit(child, depth + 1);
    });
  };
  visit(root, 1);
  return out;
}
