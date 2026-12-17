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
}

export const ConnectContext = createContext<ConnectDeps | null>(null);

export function useConnectDeps(): ConnectDeps {
  const value = useContext(ConnectContext);
  if (!value) throw new Error('Connect components must be rendered inside ConnectContext');
  return value;
}
