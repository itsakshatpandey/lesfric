import type { Entry, TaskOption } from '../api/chronicle-api';

/** What an entry should be linked to: any number of existing tasks, and maybe a new one. */
export interface TaskChoice {
  tasks: TaskOption[];
  newTask: { name: string; goalId: string | null } | null;
  /** Multipliers as typed, by task id or `NEW_TASK`. A blank one takes an equal part of the rest. */
  multipliers: Record<string, string>;
}

export const NEW_TASK = 'new';

export const NO_TASK: TaskChoice = { tasks: [], newTask: null, multipliers: {} };

export const hasTask = (choice: TaskChoice) => choice.tasks.length > 0 || choice.newTask !== null;

export function choiceOfEntry(entry: Entry | undefined): TaskChoice {
  return {
    tasks: (entry?.tasks ?? []).map(({ id, name, goalId, goalName, categoryId }) => ({
      id,
      name,
      goalId,
      goalName,
      categoryId,
    })),
    newTask: null,
    multipliers: entry?.customShares
      ? Object.fromEntries(
          entry.tasks.map((t) => [t.id, String(Math.round(t.share * 1000) / 1000)]),
        )
      : {},
  };
}

const keysOf = ({ tasks, newTask }: TaskChoice) => [
  ...tasks.map((t) => t.id),
  ...(newTask ? [NEW_TASK] : []),
];

/**
 * What each task gets, in order, or `null` for equal parts. `error` says what is wrong with
 * what was typed.
 */
export function sharesOf(choice: TaskChoice): { shares: number[] | null; error: string | null } {
  const keys = keysOf(choice);
  const typed = keys.map((k) => choice.multipliers[k]?.trim() ?? '');
  if (keys.length < 2 || typed.every((t) => t === '')) return { shares: null, error: null };
  const fail = (error: string) => ({ shares: null, error });
  const given = typed.map((t) => (t === '' ? null : Number(t)));
  if (given.some((n) => n !== null && !(n > 0 && n <= 1))) {
    return fail('Each multiplier has to be more than 0 and at most 1.');
  }
  const sum = given.reduce<number>((total, n) => total + (n ?? 0), 0);
  const blanks = given.filter((n) => n === null).length;
  if (blanks > 0 && sum >= 1) return fail('Nothing is left for the blank ones.');
  if (blanks === 0 && Math.abs(sum - 1) > 0.01) {
    return fail(`The multipliers add up to ${String(Math.round(sum * 1000) / 1000)}, not 1.`);
  }
  const shares = given.map((n) => n ?? (1 - sum) / blanks);
  const total = shares.reduce((a, b) => a + b, 0);
  return { shares: shares.map((n) => n / total), error: null };
}

/** Whether the entry chooses a category: some task, or the lack of one, leaves it open. */
export function takesCategory({ tasks, newTask }: TaskChoice): boolean {
  if (tasks.length === 0 && !newTask) return true;
  return (
    tasks.some((t) => t.goalId === null && !t.categoryId) ||
    (newTask !== null && newTask.goalId === null)
  );
}

/** The fields that link an entry to what was chosen. */
export function linksOf(choice: TaskChoice, categoryId: string) {
  return {
    taskIds: choice.tasks.map((t) => t.id),
    ...(choice.newTask && {
      newTask: { name: choice.newTask.name.trim(), goalId: choice.newTask.goalId },
    }),
    ...(takesCategory(choice) && { categoryId: categoryId || null }),
    taskShares: sharesOf(choice).shares,
  };
}
