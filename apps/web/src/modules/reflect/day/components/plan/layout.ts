import type { WeekChoice, WeekPerson } from '@lesfric/contracts';
import { hierarchy, tree } from 'd3-hierarchy';

export const NODE_W = 164;
export const NODE_H = 60;
const GAP_X = 20;
const LEVEL = 100;
const TREE_GAP = 84;

export interface Placed {
  goal: WeekChoice;
  /** The centre of the node. */
  x: number;
  y: number;
  /** Ids from the root of its tree down to itself. */
  path: string[];
}

export interface TreeBox {
  root: WeekChoice;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Item {
  goal: WeekChoice;
  children: Item[];
}

/** Every tree laid out top down, side by side in one row. */
export function layoutForest(goals: readonly WeekChoice[]) {
  const known = new Set(goals.map((g) => g.id));
  const below = new Map<string | null, WeekChoice[]>();
  for (const g of goals) {
    const parent = g.parentId && known.has(g.parentId) ? g.parentId : null;
    below.set(parent, [...(below.get(parent) ?? []), g]);
  }
  const item = (goal: WeekChoice): Item => ({
    goal,
    children: (below.get(goal.id) ?? []).map(item),
  });
  const nodes: Placed[] = [];
  const trees: TreeBox[] = [];
  let left = 0;
  for (const root of below.get(null) ?? []) {
    const laid = tree<Item>().nodeSize([NODE_W + GAP_X, LEVEL])(hierarchy(item(root)));
    const all = laid.descendants();
    const min = Math.min(...all.map((n) => n.x)) - NODE_W / 2;
    const width = Math.max(...all.map((n) => n.x)) + NODE_W / 2 - min;
    const height = Math.max(...all.map((n) => n.y)) + NODE_H;
    trees.push({ root, x: left, y: 0, width, height });
    for (const n of all) {
      nodes.push({
        goal: n.data.goal,
        x: left + n.x - min,
        y: n.y + NODE_H / 2,
        path: n
          .ancestors()
          .map((a) => a.data.goal.id)
          .reverse(),
      });
    }
    left += width + TREE_GAP;
  }
  return {
    nodes,
    trees,
    width: Math.max(0, left - TREE_GAP),
    height: Math.max(0, ...trees.map((t) => t.height)),
  };
}

export interface Star {
  person: WeekPerson;
  /** From the middle, where you are. */
  x: number;
  y: number;
}

export interface Ring {
  rx: number;
  ry: number;
}

/** Points spread evenly along an ellipse, the first `skip` of a step past the top. */
function around({ rx, ry }: Ring, count: number, skip: number) {
  const fine = 360;
  const at = (i: number) => {
    const a = (i / fine) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(a) * rx, y: Math.sin(a) * ry };
  };
  const lengths = [0];
  for (let i = 1; i <= fine; i++) {
    const [p, q] = [at(i - 1), at(i)];
    lengths.push((lengths[i - 1] as number) + Math.hypot(q.x - p.x, q.y - p.y));
  }
  const whole = lengths[fine] as number;
  return Array.from({ length: count }, (_, k) =>
    at(lengths.findIndex((l) => l >= (whole * (k + skip)) / count)),
  );
}

/**
 * The people around you, nearest first, on up to two flat rings. On each, those who worked on a
 * goal with you take the places facing the goals below.
 */
export function layoutOrbit(
  people: readonly WeekPerson[],
  shown: ReadonlySet<string>,
): { stars: Star[]; rings: Ring[] } {
  const inner = people.length <= 9 ? people.length : 8;
  const outer = people.length - inner;
  const rings: Ring[] = [];
  if (inner > 0) rings.push({ rx: 235, ry: 84 });
  if (outer > 0) rings.push({ rx: Math.max(330, outer * 37), ry: 156 });
  const stars = rings.flatMap((ring, i) => {
    const group = i === 0 ? people.slice(0, inner) : people.slice(inner);
    const linked = (p: WeekPerson) => p.goalIds.some((id) => shown.has(id));
    const order = [...group.filter(linked), ...group.filter((p) => !linked(p))];
    const places = around(ring, group.length, i === 0 ? 0.5 : 0);
    if (group.some(linked)) places.sort((p, q) => q.y - p.y);
    return order.map((person, k) => ({ person, ...(places[k] as { x: number; y: number }) }));
  });
  return { stars, rings };
}

/** A jagged way along a link, the same every time for the same `seed`. */
export function bolt(x1: number, y1: number, x2: number, y2: number, seed: number): string {
  const steps = 7;
  let d = `M${String(x1)} ${String(y1)}`;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    // The same S curve the link takes, thrown off course a little at every step.
    const ease = t * t * (3 - 2 * t);
    const off = Math.sin(seed * 12.9 + i * 78.2) * 11;
    d += `L${(x1 + (x2 - x1) * ease + off).toFixed(1)} ${(y1 + (y2 - y1) * t).toFixed(1)}`;
  }
  return `${d}L${String(x2)} ${String(y2)}`;
}

/**
 * The links that carry current: where picks share a tree, the ways from each up to the goal
 * they have in common. A link is named after its lower end.
 */
export function chargedLinks(nodes: readonly Placed[], picked: ReadonlySet<string>): Set<string> {
  const byTree = new Map<string, string[][]>();
  for (const n of nodes) {
    if (!picked.has(n.goal.id)) continue;
    const root = n.path[0] as string;
    byTree.set(root, [...(byTree.get(root) ?? []), n.path]);
  }
  const out = new Set<string>();
  for (const paths of byTree.values()) {
    const [first = [], ...rest] = paths;
    if (rest.length === 0) continue;
    let shared = 0;
    while (shared < first.length && rest.every((p) => p[shared] === first[shared])) shared += 1;
    for (const p of paths) for (const id of p.slice(shared)) out.add(id);
  }
  return out;
}
