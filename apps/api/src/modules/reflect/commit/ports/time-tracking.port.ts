import type { Tx } from '../../../../shared/db/unit-of-work.js';

export interface DetachedTask {
  id: string;
  name: string;
  /** The category of the task's goal at the moment the task goes away. */
  categoryId: string | null;
}

/** What Commit needs from Chronicle. Chronicle provides the implementation. */
export interface TimeTrackingPort {
  /**
   * Called inside the transaction that deletes tasks. Their time entries are kept, unlinked,
   * with the task's name and category copied onto them.
   */
  detachTasks(userId: string, tasks: readonly DetachedTask[], tx: Tx): Promise<void>;
}
