import type { DateString } from '../../../../shared/time/dates.js';

export type GoalStatus = 'active' | 'paused' | 'achieved' | 'abandoned';
export type AutoPauseMode = 'inherit' | 'on' | 'off';
export type StatusChangedBy = 'user' | 'system';

export interface Goal {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  priority: number;
  isRoot: boolean;
  isFocused: boolean;
  parentGoalId: string | null;
  /** A Chronicle category. If any ancestor has one, this is the same one. */
  categoryId: string | null;
  deadline: DateString | null;
  status: GoalStatus;
  statusChangedAt: Date;
  statusChangedBy: StatusChangedBy;
  lastActivityAt: Date;
  autoPauseMode: AutoPauseMode;
  autoPauseAfterDays: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewGoal = Omit<Goal, 'createdAt' | 'updatedAt' | 'parentGoalId'>;

export type TaskKind = 'one_off' | 'recurring';
export type TaskStatus = 'not_started' | 'started' | 'paused' | 'completed' | 'cancelled';

export type Recurrence =
  | { type: 'daily' }
  | { type: 'weekly'; daysOfWeek: number[] }
  | { type: 'interval'; everyNDays: number };

export interface Task {
  id: string;
  userId: string;
  /** Null for a task that isn't under any goal. */
  goalId: string | null;
  /** Only for a task without a goal. */
  categoryId: string | null;
  name: string;
  description: string | null;
  kind: TaskKind;
  status: TaskStatus;
  completedAt: Date | null;
  recurrence: Recurrence | null;
  startsOn: DateString | null;
  completionCount: number;
  lastCompletedOn: DateString | null;
  priority: number;
  deadline: DateString | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewTask = Omit<Task, 'createdAt' | 'updatedAt'>;

export interface TaskCompletion {
  id: string;
  userId: string;
  taskId: string;
  date: DateString;
  note: string | null;
  createdAt: Date;
}

export type NewTaskCompletion = Omit<TaskCompletion, 'createdAt'>;

export interface DeadlineConflict {
  type: 'goal' | 'task';
  id: string;
  name: string;
  deadline: DateString;
}
