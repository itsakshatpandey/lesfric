import { useEffect, useRef, useState } from 'react';
import type { LaidOutNode, Point } from '../domain/tree-layout';

const DURATION = 420;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Positions to draw the nodes at. When the layout changes, nodes travel from where they are
 * to where they belong; a node that is new grows out of its parent.
 */
export function useAnimatedPositions(nodes: readonly LaidOutNode[]): ReadonlyMap<string, Point> {
  const current = useRef<Map<string, Point>>(new Map());
  const [positions, setPositions] = useState<ReadonlyMap<string, Point>>(current.current);

  useEffect(() => {
    const before = current.current;
    const from = new Map<string, Point>();
    for (const n of nodes) {
      const parent = n.parentId ? (before.get(n.parentId) ?? from.get(n.parentId)) : undefined;
      from.set(n.id, before.get(n.id) ?? parent ?? { x: n.x, y: n.y });
    }
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = instant ? 1 : ease(Math.min(1, Math.max(0, now - start) / DURATION));
      const next = new Map<string, Point>();
      for (const n of nodes) {
        const a = from.get(n.id) ?? n;
        next.set(n.id, { x: a.x + (n.x - a.x) * t, y: a.y + (n.y - a.y) * t });
      }
      current.current = next;
      setPositions(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [nodes]);

  return positions;
}
