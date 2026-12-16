import { createContext, useContext } from 'react';
import type { CommitApi } from '../api/commit-api';
import type { TimeStatsSource } from '../api/time-stats';

export interface CommitDeps {
  api: CommitApi;
  timeStats: TimeStatsSource;
  /** The user's timezone, which decides what "today" is. */
  timezone: string;
}

export const CommitContext = createContext<CommitDeps | null>(null);

export function useCommitDeps(): CommitDeps {
  const value = useContext(CommitContext);
  if (!value) throw new Error('Commit components must be rendered inside CommitContext');
  return value;
}
