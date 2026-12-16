import type { GoalTreeNodeResponse } from '@lesfric/contracts';

export interface TreeSummary {
  /** Goals below the root, not counting the root. */
  subgoals: number;
  /** All tasks in the root and below. */
  tasks: number;
  /** One-off tasks that count towards progress (cancelled ones don't). */
  countable: number;
  done: number;
}

export function summarise(root: GoalTreeNodeResponse): TreeSummary {
  const out: TreeSummary = { subgoals: -1, tasks: 0, countable: 0, done: 0 };
  const visit = (node: GoalTreeNodeResponse) => {
    out.subgoals += 1;
    for (const task of node.tasks ?? []) {
      out.tasks += 1;
      if (task.kind !== 'one_off' || task.status === 'cancelled') continue;
      out.countable += 1;
      if (task.status === 'completed') out.done += 1;
    }
    node.children.forEach(visit);
  };
  visit(root);
  return out;
}

export function findNode(root: GoalTreeNodeResponse, id: string): GoalTreeNodeResponse | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${String(n)} ${n === 1 ? one : many}`;
