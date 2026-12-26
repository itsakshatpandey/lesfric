import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../shared/time/dates.js';
import type { NewTask, Task, TaskKind, TaskStatus } from '../domain/types.js';

export interface TaskFilter {
  status?: TaskStatus | undefined;
  kind?: TaskKind | undefined;
  /** Only tasks that aren't under any goal. */
  unparented?: boolean | undefined;
}

export type TaskPatch = Partial<
  Omit<NewTask, 'id' | 'userId' | 'goalId' | 'completionCount' | 'lastCompletedOn'>
>;

export interface TaskRepository {
  findById(userId: string, id: string, tx?: Tx): Promise<Task | null>;
  findByIds(userId: string, ids: string[], tx?: Tx): Promise<Task[]>;
  listByGoals(userId: string, goalIds: string[], filter?: TaskFilter, tx?: Tx): Promise<Task[]>;
  listAll(userId: string, filter?: TaskFilter): Promise<Task[]>;
  countByGoal(userId: string, goalId: string, tx?: Tx): Promise<number>;
  maxPriority(userId: string, goalId: string | null, tx?: Tx): Promise<number | null>;
  create(task: NewTask, tx?: Tx): Promise<Task>;
  update(userId: string, id: string, patch: TaskPatch, tx?: Tx): Promise<Task | null>;
  reassign(userId: string, taskIds: string[], goalId: string | null, tx?: Tx): Promise<void>;
  clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void>;
  setDeadlines(
    userId: string,
    updates: { id: string; deadline: DateString }[],
    tx?: Tx,
  ): Promise<void>;
  /** Returns how many of the ids were found. */
  bulkSetPriority(
    userId: string,
    items: { id: string; priority: number }[],
    tx?: Tx,
  ): Promise<number>;
  setCompletionCache(
    userId: string,
    taskId: string,
    cache: { completionCount: number; lastCompletedOn: DateString | null },
    tx?: Tx,
  ): Promise<void>;
  findIdsByGoals(userId: string, goalIds: string[], tx?: Tx): Promise<string[]>;
  deleteMany(userId: string, ids: string[], tx?: Tx): Promise<void>;
}
