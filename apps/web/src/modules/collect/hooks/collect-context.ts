import { createContext, useContext, type ComponentType } from 'react';
import type { CollectApi } from '../api/collect-api';

export interface Named {
  id: string;
  name: string;
}

export interface CollectDeps {
  api: CollectApi;
  timezone: string;
  categories: () => Promise<Named[]>;
  /** Tasks that are still open, named with their goal. */
  tasks: () => Promise<Named[]>;
  PeoplePicker: ComponentType<{ value: string[]; onChange: (ids: string[]) => void }>;
}

export const CollectContext = createContext<CollectDeps | null>(null);

export function useCollectDeps(): CollectDeps {
  const deps = useContext(CollectContext);
  if (!deps) throw new Error('CollectContext is missing');
  return deps;
}
