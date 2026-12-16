import type { OnDeadlineConflict } from '@lesfric/contracts';
import type { Tx } from '../../../../shared/db/unit-of-work.js';
import { DeadlineConflictError } from '../../../../shared/errors/app-error.js';
import type { DateString } from '../../../../shared/time/dates.js';
import { findConflicts, limitFor } from '../domain/deadlines.js';
import type { DeadlineConflict, Goal } from '../domain/types.js';
import type { GoalRepository } from '../repositories/goal.repository.js';
import type { TaskRepository } from '../repositories/task.repository.js';

/** Enforces the rule that nothing may be due after the goal it belongs to. */
export class DeadlineService {
  constructor(
    private readonly goals: GoalRepository,
    private readonly tasks: TaskRepository,
  ) {}

  /** The latest deadline allowed for anything directly inside `goal`. Null means no limit. */
  async limitForGoal(userId: string, goal: Goal | null, tx?: Tx): Promise<DateString | null> {
    if (!goal) return null;
    if (goal.deadline) return goal.deadline;
    return limitFor(await this.goals.getAncestors(userId, goal.id, tx));
  }

  async assertOwnWithin(
    userId: string,
    item: { type: 'goal' | 'task'; id: string; name: string; deadline: DateString | null },
    parent: Goal | null,
    tx?: Tx,
  ): Promise<void> {
    const conflicts = findConflicts([item], await this.limitForGoal(userId, parent, tx));
    if (conflicts.length > 0) throw new DeadlineConflictError(conflicts);
  }

  /** Goals below `rootId` and one-off tasks in `rootId` or below that are due after `limit`. */
  async subtreeConflicts(
    userId: string,
    rootId: string,
    limit: DateString | null,
    tx?: Tx,
  ): Promise<DeadlineConflict[]> {
    if (!limit) return [];
    const subtree = await this.goals.getSubtree(userId, rootId, tx);
    const tasks = await this.tasks.listByGoals(
      userId,
      subtree.map((g) => g.id),
      { kind: 'one_off' },
      tx,
    );
    return findConflicts(
      [
        ...subtree
          .filter((g) => g.id !== rootId)
          .map((g) => ({ type: 'goal' as const, id: g.id, name: g.name, deadline: g.deadline })),
        ...tasks.map((t) => ({
          type: 'task' as const,
          id: t.id,
          name: t.name,
          deadline: t.deadline,
        })),
      ],
      limit,
    );
  }

  /** Either refuses the change, listing what is in the way, or pulls everything in to `limit`. */
  async resolve(
    userId: string,
    conflicts: DeadlineConflict[],
    limit: DateString | null,
    mode: OnDeadlineConflict,
    tx?: Tx,
  ): Promise<void> {
    if (conflicts.length === 0 || !limit) return;
    if (mode === 'reject') throw new DeadlineConflictError(conflicts);
    const clampTo = (type: 'goal' | 'task') =>
      conflicts.filter((c) => c.type === type).map((c) => ({ id: c.id, deadline: limit }));
    await this.goals.setDeadlines(userId, clampTo('goal'), tx);
    await this.tasks.setDeadlines(userId, clampTo('task'), tx);
  }
}
