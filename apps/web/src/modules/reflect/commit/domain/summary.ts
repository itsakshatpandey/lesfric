import type { GoalTreeNodeResponse } from '@lesfric/contracts';

export interface TreeSummary {
  /** Goals below the root, not counting the root. */
  subgoals: number;
  /** All tasks in the root and below. */
  taskIds: string[];
  tasks: number;
  /** One-off tasks that are completed, plus every time a recurring task was done. */
  completed: number;
}

export function summarise(root: GoalTreeNodeResponse): TreeSummary {
  const out: TreeSummary = { subgoals: -1, taskIds: [], tasks: 0, completed: 0 };
  const visit = (node: GoalTreeNodeResponse) => {
    out.subgoals += 1;
    for (const task of node.tasks ?? []) {
      out.taskIds.push(task.id);
      out.tasks += 1;
      if (task.kind === 'recurring') out.completed += task.completionCount;
      else if (task.status === 'completed') out.completed += 1;
    }
    node.children.forEach(visit);
  };
  visit(root);
  return out;
}

/** '45m', '12h 05m' */
export function hours(minutes: number): string {
  if (minutes < 60) return `${String(minutes)}m`;
  const m = minutes % 60;
  return `${String(Math.floor(minutes / 60))}h${m ? ` ${String(m).padStart(2, '0')}m` : ''}`;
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
