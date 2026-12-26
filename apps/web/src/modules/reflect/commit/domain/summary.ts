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
  return summariseAll([root]);
}

/**
 * Totals over several trees. They may overlap, because a sub-goal shown on the dashboard is also
 * part of its parent's tree, so each task counts once.
 */
export function summariseAll(roots: readonly GoalTreeNodeResponse[]): TreeSummary {
  const out: TreeSummary = { subgoals: -1, taskIds: [], tasks: 0, completed: 0 };
  const seen = new Set<string>();
  const visit = (node: GoalTreeNodeResponse) => {
    out.subgoals += 1;
    for (const task of node.tasks ?? []) {
      if (seen.has(task.id)) continue;
      seen.add(task.id);
      out.taskIds.push(task.id);
      out.tasks += 1;
      if (task.kind === 'recurring') out.completed += task.completionCount;
      else if (task.status === 'completed') out.completed += 1;
    }
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return out;
}

/** Where the tasks of several trees stand. Trees may overlap, so each task counts once. */
export function taskCounts(roots: readonly GoalTreeNodeResponse[]) {
  const tasks = new Map<string, NonNullable<GoalTreeNodeResponse['tasks']>[number]>();
  const visit = (node: GoalTreeNodeResponse) => {
    for (const task of node.tasks ?? []) tasks.set(task.id, task);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  const open = [...tasks.values()].filter(
    (t) => t.status !== 'completed' && t.status !== 'cancelled',
  );
  return { open: open.length, overdue: open.filter((t) => t.isOverdue).length };
}

/**
 * What is coming up in several trees: open tasks due by `until`, and the recurring tasks
 * scheduled for today with how many of those are done.
 */
export function upcoming(roots: readonly GoalTreeNodeResponse[], until: string) {
  const tasks = new Map<string, NonNullable<GoalTreeNodeResponse['tasks']>[number]>();
  const visit = (node: GoalTreeNodeResponse) => {
    for (const task of node.tasks ?? []) tasks.set(task.id, task);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  const open = [...tasks.values()].filter(
    (t) => t.status !== 'completed' && t.status !== 'cancelled',
  );
  const repeats = open.filter((t) => t.kind === 'recurring' && t.isScheduledToday);
  return {
    dueSoon: open.filter(
      (t) =>
        t.kind !== 'recurring' &&
        !t.isOverdue &&
        t.effectiveDeadline &&
        t.effectiveDeadline <= until,
    ).length,
    repeats: repeats.length,
    repeatsDone: repeats.filter((t) => t.isDoneToday).length,
  };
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

/**
 * Arranges the dashboard's goals like folders: each sits under its nearest ancestor that is on the
 * dashboard too. The `null` key holds the goals with no such ancestor. Order is kept.
 */
export function nestGoals<G extends { id: string }>(
  goals: readonly G[],
  trees: readonly GoalTreeNodeResponse[],
): Map<string | null, G[]> {
  const listed = new Set(goals.map((g) => g.id));
  const parents = new Map<string, string>();
  const visit = (node: GoalTreeNodeResponse, above: string | null) => {
    if (above && listed.has(node.id)) parents.set(node.id, above);
    const next = listed.has(node.id) ? node.id : above;
    node.children.forEach((child) => {
      visit(child, next);
    });
  };
  trees.forEach((tree) => {
    visit(tree, null);
  });
  const out = new Map<string | null, G[]>();
  for (const goal of goals) {
    const key = parents.get(goal.id) ?? null;
    out.set(key, [...(out.get(key) ?? []), goal]);
  }
  return out;
}

/**
 * The tasks to show under a focused goal: its own and those of the goals below it, leaving out
 * goals that are focused themselves, which list their own.
 */
export function focusTasks(tree: GoalTreeNodeResponse, focused: ReadonlySet<string>) {
  const out = [...(tree.tasks ?? [])];
  const visit = (node: GoalTreeNodeResponse) => {
    if (focused.has(node.id)) return;
    out.push(...(node.tasks ?? []));
    node.children.forEach(visit);
  };
  tree.children.forEach(visit);
  return out;
}
