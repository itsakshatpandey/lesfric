import type { TaskResponse } from '@lesfric/contracts';

type Status = TaskResponse['status'];
type Kind = TaskResponse['kind'];

interface Move {
  to: Status;
  label: string;
}

/** The status changes the API allows, worded as actions. Keep in step with the backend. */
const moves: Record<Kind, Partial<Record<Status, Move[]>>> = {
  one_off: {
    not_started: [
      { to: 'started', label: 'Start' },
      { to: 'cancelled', label: 'Cancel task' },
    ],
    started: [
      { to: 'paused', label: 'Pause' },
      { to: 'cancelled', label: 'Cancel task' },
    ],
    paused: [
      { to: 'started', label: 'Resume' },
      { to: 'cancelled', label: 'Cancel task' },
    ],
    completed: [{ to: 'started', label: 'Reopen' }],
    cancelled: [{ to: 'not_started', label: 'Restore' }],
  },
  recurring: {
    started: [
      { to: 'paused', label: 'Pause' },
      { to: 'completed', label: 'Complete for good' },
      { to: 'cancelled', label: 'Cancel task' },
    ],
    paused: [
      { to: 'started', label: 'Resume' },
      { to: 'completed', label: 'Complete for good' },
      { to: 'cancelled', label: 'Cancel task' },
    ],
    completed: [{ to: 'started', label: 'Reopen' }],
    cancelled: [{ to: 'started', label: 'Restore' }],
  },
};

export function statusMoves(kind: Kind, from: Status): Move[] {
  return moves[kind][from] ?? [];
}

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function describeRecurrence(rec: NonNullable<TaskResponse['recurrence']>): string {
  switch (rec.type) {
    case 'daily':
      return 'every day';
    case 'weekly':
      return rec.daysOfWeek.map((d) => days[d - 1]).join(' ');
    case 'interval':
      return `every ${String(rec.everyNDays)} days`;
  }
}
