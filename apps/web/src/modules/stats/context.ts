import { createContext, use } from 'react';
import type { StatsApi } from './api';

export const StatsContext = createContext<StatsApi | null>(null);

export function useStatsApi(): StatsApi {
  const api = use(StatsContext);
  if (!api) throw new Error('StatsContext is missing');
  return api;
}
