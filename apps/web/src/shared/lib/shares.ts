/**
 * A time entry on several tasks is shared between them: each task, its goal and its
 * category get that part of the time.
 */
export function shares<
  E extends {
    categoryId: string | null;
    tasks: { shareCategoryId: string | null; share: number }[];
    weight?: number;
  },
>(entry: E): (E & { task: E['tasks'][number] | null; weight: number })[] {
  const weight = entry.weight ?? 1;
  if (entry.tasks.length === 0) return [{ ...entry, task: null, weight }];
  return entry.tasks.map((task) => ({
    ...entry,
    tasks: [task],
    task,
    categoryId: task.shareCategoryId,
    // Already split: the one task left is the whole of this part.
    weight: entry.tasks.length === 1 ? weight : weight * task.share,
  }));
}
