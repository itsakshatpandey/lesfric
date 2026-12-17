import { createContext, useContext } from 'react';
import type { InsightsApi } from '../api/insights-api';

export interface InsightsDeps {
  api: InsightsApi;
  timezone: string;
}

export const InsightsContext = createContext<InsightsDeps | null>(null);

export function useInsightsDeps(): InsightsDeps {
  const value = useContext(InsightsContext);
  if (!value) throw new Error('Insights components must be rendered inside InsightsContext');
  return value;
}
