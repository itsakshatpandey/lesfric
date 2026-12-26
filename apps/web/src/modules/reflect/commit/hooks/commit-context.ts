import { createContext, useContext, type ReactNode } from 'react';
import type { CommitApi } from '../api/commit-api';
import type { TimeStatsSource } from '../api/time-stats';

export interface CommitDeps {
  api: CommitApi;
  timeStats: TimeStatsSource;
  /** The categories a goal can be put in. They are owned by Chronicle. */
  categories: () => Promise<{ id: string; name: string; archived: boolean }[]>;
  /** An extra control for the row of a task that isn't finished, such as a timer button. */
  taskAction?: (task: { id: string; name: string }) => ReactNode;
  /** Extra cards for a goal's page, such as how the goal feels. */
  goalInsights?: (goalId: string) => ReactNode;
  /** The notes taken about a goal. Notes belong to Record. */
  goalNotes?: (goalId: string) => ReactNode;
  /** The user's timezone, which decides what "today" is. */
  timezone: string;
}

export const CommitContext = createContext<CommitDeps | null>(null);

export function useCommitDeps(): CommitDeps {
  const value = useContext(CommitContext);
  if (!value) throw new Error('Commit components must be rendered inside CommitContext');
  return value;
}
