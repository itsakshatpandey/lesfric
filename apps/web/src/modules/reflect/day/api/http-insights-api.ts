import type { HttpClient } from '../../../../shared/http/client';
import type { InsightsApi } from './insights-api';

const R = '/reflect';

export function createHttpInsightsApi(http: HttpClient): InsightsApi {
  return {
    records: async (from, to) => {
      const range = `?from=${from}&to=${to}`;
      const [
        entries,
        feelings,
        feelingTypes,
        interactions,
        people,
        categories,
        goals,
        tasks,
        events,
        plans,
        progress,
      ] = await Promise.all([
        http.get(`${R}/chronicle/entries${range}`),
        http.get(`${R}/capture/feelings${range}`),
        http.get(`${R}/capture/feeling-types`),
        http.get(`${R}/connect/interactions${range}`),
        http.get(`${R}/connect/people`),
        http.get(`${R}/chronicle/categories`),
        http.get(`${R}/commit/goals`),
        http.get(`${R}/commit/tasks`),
        http.get(`${R}/capture/events`),
        http.get(`${R}/capture/plans`),
        http.get(`${R}/capture/progress`),
      ]);
      return {
        entries,
        feelings,
        feelingTypes,
        interactions,
        people,
        categories,
        goals,
        tasks,
        events,
        plans,
        progress,
      } as Awaited<ReturnType<InsightsApi['records']>>;
    },
    calendar: (from, to) => http.get(`${R}/commit/schedule${range(from, to)}`),
    onThisDay: (date) => http.get(`${R}/capture/on-this-day?date=${date}`),
    worries: () => http.get(`${R}/capture/worries`),
    setOutcome: async (id, outcome) => {
      await http.patch(`${R}/capture/feelings/${id}`, { outcome });
    },
  };
}

const range = (from: string, to: string) => `?from=${from}&to=${to}`;
