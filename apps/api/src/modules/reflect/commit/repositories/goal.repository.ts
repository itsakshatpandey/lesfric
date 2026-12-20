import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../shared/time/dates.js';
import type { Goal, GoalStatus, NewGoal } from '../domain/types.js';

export interface GoalFilter {
  isRoot?: boolean | undefined;
  parentGoalId?: string | null | undefined;
  status?: GoalStatus | undefined;
}

export type GoalPatch = Partial<
  Pick<
    Goal,
    | 'name'
    | 'description'
    | 'priority'
    | 'isRoot'
    | 'isFocused'
    | 'deadline'
    | 'status'
    | 'statusChangedAt'
    | 'statusChangedBy'
    | 'lastActivityAt'
    | 'autoPauseMode'
    | 'autoPauseAfterDays'
  >
>;

/**
 * How the tree is stored is the implementation's business: callers only ever see
 * `parentGoalId`. Every method is scoped to one user unless its name says otherwise.
 */
export interface GoalRepository {
  findById(userId: string, id: string, tx?: Tx): Promise<Goal | null>;
  findByIds(userId: string, ids: string[], tx?: Tx): Promise<Goal[]>;
  /** Sets the category of a goal and of everything below it. */
  setSubtreeCategory(
    userId: string,
    rootId: string,
    categoryId: string | null,
    tx: Tx,
  ): Promise<void>;
  /** Removes a category from every goal that has it. */
  clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void>;
  list(userId: string, filter: GoalFilter): Promise<Goal[]>;
  listAll(userId: string): Promise<Goal[]>;
  findChildren(userId: string, parentId: string, tx?: Tx): Promise<Goal[]>;
  countChildren(userId: string, id: string, tx?: Tx): Promise<number>;
  /** Includes the root itself. */
  getSubtree(userId: string, rootId: string, tx?: Tx): Promise<Goal[]>;
  /** Includes the root itself. */
  getSubtreeIds(userId: string, rootId: string, tx?: Tx): Promise<string[]>;
  /** Nearest first. */
  getAncestors(userId: string, goalId: string, tx?: Tx): Promise<Goal[]>;
  /** Ancestors (nearest first) of each of the given goals, in a fixed number of queries. */
  getAncestorsForMany(userId: string, goalIds: string[], tx?: Tx): Promise<Map<string, Goal[]>>;
  isDescendant(userId: string, candidateId: string, ofId: string, tx?: Tx): Promise<boolean>;
  maxPriority(userId: string, parentGoalId: string | null, tx?: Tx): Promise<number | null>;
  create(goal: NewGoal, parentGoalId: string | null, tx?: Tx): Promise<Goal>;
  /** Plain fields only. Use `moveSubtree` to change the parent. */
  update(userId: string, id: string, patch: GoalPatch, tx?: Tx): Promise<Goal | null>;
  /** Re-parents a goal together with everything below it. Must run inside a transaction. */
  moveSubtree(userId: string, goalId: string, newParentId: string | null, tx: Tx): Promise<void>;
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
  /** Records activity and reactivates any paused goal among `ids`. Returns the reactivated ids. */
  touchActivity(userId: string, ids: string[], at: Date, tx?: Tx): Promise<string[]>;
  /** Pauses the goals that are still active and have had no activity since it was read. */
  pauseMany(
    userId: string,
    goals: Pick<Goal, 'id' | 'lastActivityAt'>[],
    at: Date,
  ): Promise<number>;
  /** Not scoped to a user: for background jobs only. */
  listUserIdsWithAutoPauseOn(): Promise<string[]>;
  deleteMany(userId: string, ids: string[], tx?: Tx): Promise<void>;
}
