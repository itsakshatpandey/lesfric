import type { RequestContext } from '../../../shared/http/request-context.js';

export interface ReviewCommit {
  outline(userId: string): Promise<
    {
      id: string;
      name: string;
      parentGoalId: string | null;
      status: 'active' | 'paused' | 'achieved' | 'abandoned';
      priority: number;
      taskIds: string[];
    }[]
  >;
  assertGoalsExist(userId: string, goalIds: readonly string[]): Promise<void>;
}

export interface ReviewChronicle {
  listEntries(
    ctx: RequestContext,
    filter: { from?: Date; to?: Date },
  ): Promise<{ start: Date; end: Date | null; taskIds: string[]; taskWeights: number[] }[]>;
}
