import { createContext, useContext } from 'react';
import type { ReachApi } from '../api/reach-api';

export interface ReachDeps {
  api: ReachApi;
  /** Goals belong to Commit; the app says how to make one. */
  createGoal: (name: string) => Promise<{ id: string }>;
}

export const ReachContext = createContext<ReachDeps | null>(null);

export function useReachDeps(): ReachDeps {
  const value = useContext(ReachContext);
  if (!value) throw new Error('Reach components must be rendered inside ReachContext');
  return value;
}
