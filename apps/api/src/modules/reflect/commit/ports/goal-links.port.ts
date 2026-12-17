import type { Tx } from '../../../../shared/db/unit-of-work.js';

/** What Commit needs from modules that point at goals. Capture provides the implementation. */
export interface GoalLinksPort {
  /** Called inside the transaction that deletes goals, to take them off whatever links to them. */
  detachGoals(userId: string, goalIds: readonly string[], tx: Tx): Promise<void>;
}
