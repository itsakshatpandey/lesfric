export type Mark = 'done' | 'partly' | 'no';

export interface StoredAim {
  goalId: string;
  /** The Monday of the week it was set or marked in. */
  week: string;
  text: string | null;
  hours: number | null;
  mark: Mark | null;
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
}

export type StoredPlan = PlanFields & { id: string };

export interface StoredDecision {
  id: string;
  goalId: string | null;
  action: 'lower_aim' | 'move' | 'pause' | 'keep' | 'drop' | 'split' | 'experiment';
  text: string;
  until: string | null;
  date: string;
  verdict: 'keep' | 'undo' | null;
}
