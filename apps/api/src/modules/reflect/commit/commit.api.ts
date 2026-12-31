import type { Tx } from '../../../shared/db/unit-of-work.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { GoalStatus, TaskKind, TaskStatus } from './domain/types.js';

export interface TaskInfo {
  id: string;
  name: string;
  kind: TaskKind;
  status: TaskStatus;
  /** Null, with an empty `goalName`, for a task that isn't under any goal. */
  goalId: string | null;
  goalName: string;
  /** The category of the task's goal. */
  categoryId: string | null;
}

/** The tasks that count towards a goal, grouped the way its statistics are shown. */
export interface GoalScope {
  /** Direct sub-goals, each with the ids of every task in its subtree. */
  children: { id: string; name: string; taskIds: string[] }[];
  /** Tasks directly on the goal. */
  tasks: { id: string; name: string }[];
}

/**
 * What Commit exposes to other modules. Methods that take a `tx` run in the caller's
 * transaction, so the caller's writes and Commit's commit together.
 */
export interface TaskSummary {
  id: string;
  name: string;
  goalId: string | null;
  categoryId: string | null;
  kind: TaskKind;
  status: TaskStatus;
  completedAt: Date | null;
}

export interface CommitApi {
  /**
   * Records that work was done on a task at `at`: its goal and that goal's ancestors get
   * their activity timestamp bumped, and any of them that are paused become active. A task
   * that was not started or was paused becomes started.
   */
  recordActivity(ctx: RequestContext, taskId: string, at: Date, tx: Tx): Promise<void>;
  /**
   * Marks a one-off task completed, or records a recurring task as done on the local date
   * of `at`. Does nothing if that is already the case.
   */
  completeTask(
    ctx: RequestContext,
    taskId: string,
    done: { at: Date; note: string | null },
    tx: Tx,
  ): Promise<void>;
  /** Creates a one-off task and returns its id. */
  createTask(
    ctx: RequestContext,
    input: { name: string; goalId: string | null; categoryId?: string | null },
    tx: Tx,
  ): Promise<string>;
  /** Looks up the given tasks. Ids that don't exist are missing from the result. */
  describeTasks(
    ctx: RequestContext,
    taskIds: readonly string[],
    tx?: Tx,
  ): Promise<Map<string, TaskInfo>>;
  /** Every goal, highest priority first, with the tasks directly on it. */
  outline(userId: string): Promise<
    {
      id: string;
      name: string;
      parentGoalId: string | null;
      categoryId: string | null;
      status: GoalStatus;
      priority: number;
      deadline: string | null;
      taskIds: string[];
    }[]
  >;
  /** Every task, with the category it counts under. */
  tasks(userId: string): Promise<TaskSummary[]>;
  /** Every task, and everything ever put on the calendar, for statistics. */
  history(userId: string): Promise<{
    tasks: TaskSummary[];
    scheduled: { taskId: string; date: string; done: boolean }[];
  }>;
  /** Throws `NotFoundError` if the goal doesn't exist. */
  goalScope(ctx: RequestContext, goalId: string): Promise<GoalScope>;
  clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void>;
  /** Throws `NotFoundError` unless every id is one of the user's goals. */
  assertGoalsExist(userId: string, goalIds: readonly string[]): Promise<void>;
}
