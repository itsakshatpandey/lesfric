import { createContext, useContext, type ComponentType } from 'react';
import type { ConnectApi } from '../api/connect-api';

export interface ConnectDeps {
  api: ConnectApi;
  /** The user's timezone, which decides where one day ends and the next begins. */
  timezone: string;
  /**
   * The editor for a time entry, which belongs to Chronicle. An interaction that comes
   * from a time entry is edited there. `date` is a local date the entry covers.
   */
  EntryEditor: ComponentType<{ id: string; date: string; onClose: () => void }>;
  /** Thoughts and feelings about a person, which belong to Capture. */
  Impressions: ComponentType<{ personId: string; name: string }>;
  /** One line summing up the feelings logged about a person, also from Capture. */
  UsualFeeling: ComponentType<{ personId: string }>;
  /** The thoughts and feelings about one interaction, shown under it. Also from Capture. */
  Linked: ComponentType<{ interactionId: string; personIds: string[] }>;
  /** You and the people around you in one week, from the week planner. `week` is its Monday. */
  PeopleGraph: ComponentType<{ week: string }>;
}

export const ConnectContext = createContext<ConnectDeps | null>(null);

export function useConnectDeps(): ConnectDeps {
  const value = useContext(ConnectContext);
  if (!value) throw new Error('Connect components must be rendered inside ConnectContext');
  return value;
}
