import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../shared/time/dates.js';
import type { NewScheduledTask, ScheduledTask } from '../domain/schedule.js';

export type SchedulePatch = Partial<Pick<ScheduledTask, 'date' | 'start' | 'end'>>;

export interface ScheduleRepository {
  findById(userId: string, id: string): Promise<ScheduledTask | null>;
  findAllDay(userId: string, taskId: string, date: DateString): Promise<ScheduledTask | null>;
  listBetween(userId: string, from: DateString, to: DateString): Promise<ScheduledTask[]>;
  create(item: NewScheduledTask): Promise<ScheduledTask>;
  update(userId: string, id: string, patch: SchedulePatch): Promise<ScheduledTask | null>;
  /** False if there was nothing to delete. */
  delete(userId: string, id: string): Promise<boolean>;
  deleteByTaskIds(userId: string, taskIds: string[], tx: Tx): Promise<void>;
}
