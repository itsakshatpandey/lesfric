import type { RequestContext } from '../../../shared/http/request-context.js';

/** What Commit exposes to other modules. */
export interface CommitApi {
  /**
   * Records that work was done on a task at `at`: its goal and that goal's ancestors get
   * their activity timestamp bumped, and any of them that are paused become active.
   * Chronicle will call this when a time entry is created.
   */
  recordActivity(ctx: RequestContext, taskId: string, at: Date): Promise<void>;
}
