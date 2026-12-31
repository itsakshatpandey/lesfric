import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../shared/time/dates.js';
import type { NewTaskCompletion, TaskCompletion } from '../domain/types.js';

export interface TaskCompletionRepository {
  /** Throws `ConflictError('ALREADY_COMPLETED')` if the task is already done on that date. */
  create(completion: NewTaskCompletion, tx?: Tx): Promise<TaskCompletion>;
  delete(userId: string, taskId: string, date: DateString, tx?: Tx): Promise<boolean>;
  /** Both ends included, sorted by date. */
  list(userId: string, taskId: string, from: DateString, to: DateString): Promise<TaskCompletion[]>;
  stats(
    userId: string,
    taskId: string,
    tx?: Tx,
  ): Promise<{ count: number; lastDate: DateString | null }>;
  /** Which of the given tasks have a completion on `date`. */
  existsOn(userId: string, taskIds: string[], date: DateString, tx?: Tx): Promise<Set<string>>;
  /** For each date in the range, ends included, which of the given tasks were completed on it. */
  doneBetween(
    userId: string,
    taskIds: string[],
    from: DateString,
    to: DateString,
  ): Promise<Map<DateString, Set<string>>>;
  deleteByTaskIds(userId: string, taskIds: string[], tx?: Tx): Promise<void>;
}
