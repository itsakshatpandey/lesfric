import type { GoalStatus, TaskKind, TaskStatus } from './types.js';

export function isGoalFinished(status: GoalStatus): boolean {
  return status === 'achieved' || status === 'abandoned';
}

export function isTaskFinished(status: TaskStatus): boolean {
  return status === 'completed' || status === 'cancelled';
}

const TRANSITIONS: Record<TaskKind, Partial<Record<TaskStatus, readonly TaskStatus[]>>> = {
  one_off: {
    not_started: ['started', 'completed', 'cancelled'],
    started: ['paused', 'completed', 'cancelled'],
    paused: ['started', 'completed', 'cancelled'],
    completed: ['started'],
    cancelled: ['not_started'],
  },
  recurring: {
    started: ['paused', 'completed', 'cancelled'],
    paused: ['started', 'completed', 'cancelled'],
    completed: ['started'],
    cancelled: ['started'],
  },
};

export function checkTaskTransition(
  kind: TaskKind,
  from: TaskStatus,
  to: TaskStatus,
): { ok: true } | { ok: false; reason: 'INVALID_STATUS_TRANSITION' } {
  return TRANSITIONS[kind][from]?.includes(to)
    ? { ok: true }
    : { ok: false, reason: 'INVALID_STATUS_TRANSITION' };
}

export function initialTaskStatus(kind: TaskKind): TaskStatus {
  return kind === 'recurring' ? 'started' : 'not_started';
}

/** Used when a goal is converted into a task. */
export function goalStatusToTaskStatus(status: GoalStatus): TaskStatus {
  const map = {
    active: 'not_started',
    paused: 'paused',
    achieved: 'completed',
    abandoned: 'cancelled',
  } as const;
  return map[status];
}
