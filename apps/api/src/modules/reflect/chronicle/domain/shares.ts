interface Categorised {
  goalId: string | null;
  categoryId: string | null;
}

/** The category one task's share of an entry goes to: the task's own, or else the entry's. */
export function shareCategory(task: Categorised | undefined, own: string | null): string | null {
  return task?.goalId || task?.categoryId ? task.categoryId : own;
}

/** The part of an entry's time each of its tasks gets, adding up to 1. */
export function taskWeights(entry: { taskIds: string[]; taskShares: number[] | null }): number[] {
  const { taskIds, taskShares } = entry;
  if (taskShares?.length !== taskIds.length) return taskIds.map(() => 1 / taskIds.length);
  const total = taskShares.reduce((a, b) => a + b, 0);
  return taskShares.map((share) => share / total);
}
