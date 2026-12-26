import { createContext, useContext } from 'react';
import type { RecordApi } from '../api/record-api';

/** A goal as Record shows it. */
export interface GoalChoice {
  id: string;
  name: string;
  parentGoalId?: string | null | undefined;
}

export interface RecordDeps {
  api: RecordApi;
  /** The goals a note can be about. They belong to Commit; the app says how to load them. */
  goals: () => Promise<GoalChoice[]>;
  /** Makes a goal with that name, for a note to be linked to it. */
  createGoal: (name: string) => Promise<GoalChoice>;
}

export const RecordContext = createContext<RecordDeps | null>(null);

export function useRecordDeps(): RecordDeps {
  const value = useContext(RecordContext);
  if (!value) throw new Error('Record components must be rendered inside RecordContext');
  return value;
}

export function useRecordApi(): RecordApi {
  const value = useContext(RecordContext);
  if (!value) throw new Error('Record components must be rendered inside RecordContext');
  return value.api;
}
