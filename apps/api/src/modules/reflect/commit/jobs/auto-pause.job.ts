import type { Logger } from '../../../../shared/logger.js';
import type { Job } from '../../../../shared/scheduler/scheduler.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { isDueForPause, resolveAllAutoPause } from '../domain/auto-pause.js';
import type { GoalRepository } from '../repositories/goal.repository.js';

/** Pauses active goals that have had no activity for longer than their auto-pause setting allows. */
export class AutoPauseJob implements Job {
  readonly name = 'commit.auto-pause';
  readonly runOnStart = true;

  constructor(
    private readonly goals: GoalRepository,
    private readonly clock: Clock,
    private readonly logger: Logger,
    readonly intervalMs: number,
  ) {}

  async run(): Promise<void> {
    const userIds = await this.goals.listUserIdsWithAutoPauseOn();
    let paused = 0;
    for (const userId of userIds) {
      try {
        const now = this.clock.now();
        const all = await this.goals.listAll(userId);
        const settings = resolveAllAutoPause(all);
        const due = all.filter((g) => {
          const setting = settings.get(g.id);
          return setting !== undefined && isDueForPause(g, setting, now);
        });
        paused += await this.goals.pauseMany(userId, due, now);
      } catch (err) {
        this.logger.error({ err, userId }, 'auto-pause failed for user');
      }
    }
    this.logger.info({ users: userIds.length, paused }, 'auto-pause finished');
  }
}
