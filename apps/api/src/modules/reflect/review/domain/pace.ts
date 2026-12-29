export interface Span {
  start: number;
  end: number;
  taskIds: string[];
  /** The part of the span's time each of `taskIds` gets. */
  taskWeights: number[];
  /** 0 to 100, or null if not measured. */
  focus: number | null;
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
  /** `byGoal` times focus. */
  focused: Map<string, number>;
}

/** The time inside [from, to), added up to each goal and the goals above it. */
export function minutesIn(
  spans: readonly Span[],
  taskGoals: ReadonlyMap<string, string[]>,
  from: number,
  to: number,
): Minutes {
  const out: Minutes = { total: 0, onGoals: 0, byGoal: new Map(), focused: new Map() };
  for (const s of spans) {
    const minutes = (Math.min(s.end, to) - Math.max(s.start, from)) / 60_000;
    if (minutes <= 0) continue;
    out.total += minutes;
    for (const [i, taskId] of s.taskIds.entries()) {
      const chain = taskGoals.get(taskId);
      if (!chain) continue;
      const share = minutes * (s.taskWeights[i] ?? 0);
      out.onGoals += share;
      for (const id of chain) {
        out.byGoal.set(id, (out.byGoal.get(id) ?? 0) + share);
        const focused = share * ((s.focus ?? 100) / 100);
        out.focused.set(id, (out.focused.get(id) ?? 0) + focused);
      }
    }
  }
  return out;
}

/** Time in each category, and the focused part of it, for `days` days from a date. */
export function categoryShares(
  spans: readonly (Span & { categoryId: string | null })[],
  goals: ReadonlyMap<string, { categoryId: string | null }>,
  taskGoals: ReadonlyMap<string, string[]>,
  start: (date: string) => number,
) {
  return (date: string, days = 7) => {
    const from = start(date);
    const to = from + days * 86_400_000;
    const out = new Map<string, { tracked: number; focused: number }>();
    for (const s of spans) {
      const minutes = (Math.min(s.end, to) - Math.max(s.start, from)) / 60_000;
      if (minutes <= 0) continue;
      // Each task brings its goal's category; the rest of the time has the entry's own.
      const parts = s.taskIds.length
        ? s.taskIds.map((taskId, i) => ({
            id: goals.get(taskGoals.get(taskId)?.[0] ?? '')?.categoryId ?? s.categoryId,
            minutes: minutes * (s.taskWeights[i] ?? 0),
          }))
        : [{ id: s.categoryId, minutes }];
      for (const part of parts) {
        if (!part.id) continue;
        const sum = out.get(part.id) ?? { tracked: 0, focused: 0 };
        sum.tracked += part.minutes;
        sum.focused += part.minutes * ((s.focus ?? 100) / 100);
        out.set(part.id, sum);
      }
    }
    return out;
  };
}
