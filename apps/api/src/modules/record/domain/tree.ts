interface Node {
  id: string;
  parentNoteId: string | null;
}

/** The ids of a note's descendants, not including itself. */
export function descendantIds(nodes: readonly Node[], id: string): string[] {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentNoteId === null) continue;
    children.set(node.parentNoteId, [...(children.get(node.parentNoteId) ?? []), node.id]);
  }
  const found: string[] = [];
  const queue = [id];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const child of children.get(next) ?? []) {
      found.push(child);
      queue.push(child);
    }
  }
  return found;
}

export function canMove(nodes: readonly Node[], id: string, newParentId: string | null): boolean {
  if (newParentId === null) return true;
  return newParentId !== id && !descendantIds(nodes, id).includes(newParentId);
}

/** A note and everything under it, depth first, siblings in their order. */
export function subtree<T extends Node & { order: number }>(
  nodes: readonly T[],
  rootId: string,
): { note: T; depth: number }[] {
  const out: { note: T; depth: number }[] = [];
  const walk = (note: T, depth: number) => {
    out.push({ note, depth });
    nodes
      .filter((n) => n.parentNoteId === note.id)
      .sort((a, b) => a.order - b.order)
      .forEach((child) => {
        walk(child, depth + 1);
      });
  };
  const root = nodes.find((n) => n.id === rootId);
  if (root) walk(root, 0);
  return out;
}
