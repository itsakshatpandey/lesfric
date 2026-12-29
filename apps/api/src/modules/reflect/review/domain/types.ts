export interface StoredTarget {
  /** The id of the goal, category or person, or `people`. */
  goalId: string;
  kind: 'goal' | 'category' | 'person' | 'people';
  /** The Monday. */
  week: string;
  minutes: number | null;
  lines: { text: string; done: boolean }[];
  main: boolean;
}

export interface StoredWritten {
  categoryId: string;
  week: string;
  text: string;
}

export interface StoredChange {
  goalId: string;
  week: string;
  at: string;
  /** `dismissed` is an offered reminder turned down for the week. */
  kind: 'added' | 'changed' | 'removed' | 'dismissed';
  fromMinutes: number | null;
  toMinutes: number | null;
  doneMinutes: number;
}

export interface PlanFields {
  label: string;
  taskId: string | null;
  goalId: string | null;
  trigger: 'time' | 'after';
  minute: number | null;
  days: number[];
  afterCategoryId: string | null;
  active: boolean;
  until: string | null;
}

export type StoredPlan = PlanFields & { id: string };
