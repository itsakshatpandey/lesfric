import type { DateString } from '../../../../shared/time/dates.js';

/** A task put on a day. `start` and `end` are minutes after local midnight, both null if all-day. */
export interface ScheduledTask {
  id: string;
  userId: string;
  taskId: string;
  date: DateString;
  start: number | null;
  end: number | null;
  source: 'app' | 'google';
  /** The id of the event in the source calendar, once there is one. */
  externalId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewScheduledTask = Omit<ScheduledTask, 'createdAt' | 'updatedAt'>;

export function timesProblem(start: number | null, end: number | null): string | null {
  if ((start === null) !== (end === null)) return 'Give both a start and an end, or neither';
  if (start !== null && end !== null && end <= start) return 'The end has to be after the start';
  return null;
}
