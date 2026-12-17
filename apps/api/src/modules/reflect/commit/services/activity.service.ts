import type { Tx } from '../../../../shared/db/unit-of-work.js';
import { NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Logger } from '../../../../shared/logger.js';
import type { GoalRepository } from '../repositories/goal.repository.js';
import type { TaskRepository } from '../repositories/task.repository.js';

/** Records that work happened, which reactivates a paused goal and its paused ancestors. */
export class ActivityService {
  constructor(
    private readonly goals: GoalRepository,
    private readonly tasks: TaskRepository,
    private readonly logger: Logger,
  ) {}

  /** Runs in the caller's transaction, so the work and the reactivation commit together. */
  async recordForTask(ctx: RequestContext, taskId: string, at: Date, tx: Tx): Promise<void> {
    const task = await this.tasks.findById(ctx.userId, taskId, tx);
    if (!task) throw new NotFoundError('Task', taskId);
    if (!task.goalId) return;
    const ancestors = await this.goals.getAncestors(ctx.userId, task.goalId, tx);
    const ids = [task.goalId, ...ancestors.map((g) => g.id)];
    const reactivated = await this.goals.touchActivity(ctx.userId, ids, at, tx);
    if (reactivated.length > 0) this.logger.debug({ reactivated }, 'goals reactivated');
  }
}
