export interface Span {
  start: number;
  end: number;
  taskIds: string[];
  /** The part of the span's time each of `taskIds` gets. */
  taskWeights: number[];
}

export interface GoalNode {
  id: string;
  parentGoalId: string | null;
  taskIds: string[];
}

export const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
};

/** For every task, its goal and all the goals above it. */
export function chains(goals: readonly GoalNode[]): Map<string, string[]> {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const out = new Map<string, string[]>();
  for (const goal of goals) {
    const chain: string[] = [];
    for (let g: GoalNode | undefined = goal; g && !chain.includes(g.id);) {
      chain.push(g.id);
      g = g.parentGoalId ? byId.get(g.parentGoalId) : undefined;
    }
    for (const task of goal.taskIds) out.set(task, chain);
  }
  return out;
}

export interface Minutes {
  total: number;
  /** Time on any goal, each moment once. */
  onGoals: number;
  byGoal: Map<string, number>;
}

/** The time inside [from, to), added up to each goal and the goals above it. */
export function minutesIn(
  spans: readonly Span[],
  taskGoals: ReadonlyMap<string, string[]>,
  from: number,
  to: number,
): Minutes {
  const out: Minutes = { total: 0, onGoals: 0, byGoal: new Map() };
  for (const s of spans) {
    const minutes = (Math.min(s.end, to) - Math.max(s.start, from)) / 60_000;
    if (minutes <= 0) continue;
    out.total += minutes;
    for (const [i, taskId] of s.taskIds.entries()) {
      const chain = taskGoals.get(taskId);
      if (!chain) continue;
      const share = minutes * (s.taskWeights[i] ?? 0);
      out.onGoals += share;
      for (const id of chain) out.byGoal.set(id, (out.byGoal.get(id) ?? 0) + share);
    }
  }
  return out;
}
