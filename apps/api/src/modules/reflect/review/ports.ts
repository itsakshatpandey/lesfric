import type { RequestContext } from '../../../shared/http/request-context.js';

export interface ReviewCommit {
  outline(userId: string): Promise<
    {
      id: string;
      name: string;
      parentGoalId: string | null;
      categoryId: string | null;
      status: 'active' | 'paused' | 'achieved' | 'abandoned';
      priority: number;
      taskIds: string[];
    }[]
  >;
  /** Tasks that are not completed or cancelled. */
  openTasks(userId: string): Promise<{ id: string; name: string }[]>;
  assertGoalsExist(userId: string, goalIds: readonly string[]): Promise<void>;
}

export interface ReviewChronicle {
  listEntries(
    ctx: RequestContext,
    filter: { from?: Date; to?: Date },
  ): Promise<
    {
      start: Date;
      end: Date | null;
      focus: number | null;
      categoryId: string | null;
      personIds: string[];
      taskIds: string[];
      taskWeights: number[];
    }[]
  >;
  categories(ctx: RequestContext): Promise<{ id: string; name: string }[]>;
}

export interface ReviewConnect {
  people(userId: string): Promise<{ id: string; name: string }[]>;
  /** Interactions that have no time entry of their own. */
  interactions(
    userId: string,
  ): Promise<{ personIds: string[]; date: string | null; start: Date | null; end: Date | null }[]>;
}
