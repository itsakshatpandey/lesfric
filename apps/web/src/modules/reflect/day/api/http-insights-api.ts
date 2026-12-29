import type { CategoryResponse, TaskResponse } from '@lesfric/contracts';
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
        http.get(`${R}/capture/events${range}`),
        http.get(`${R}/capture/plans${range}`),
        http.get(`${R}/capture/progress${range}`),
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
    week: (date) => http.get(`${R}/review/week/${date}`),
    setAim: async (goalId, week, aim) => {
      await http.put(`${R}/review/aims/${goalId}/${week}`, aim);
    },
    plans: () => http.get(`${R}/review/plans`),
    savePlan: async (plan, id) => {
      if (id) await http.put(`${R}/review/plans/${id}`, plan);
      else await http.post(`${R}/review/plans`, plan);
    },
    deletePlan: async (id) => {
      await http.delete(`${R}/review/plans/${id}`);
    },
    decide: async (decision) => {
      await http.post(`${R}/review/decisions`, decision);
    },
    judge: async (id, verdict) => {
      await http.patch(`${R}/review/decisions/${id}`, { verdict });
    },
    entries: (from, to) => http.get(`${R}/chronicle/entries${range(from, to)}`),
    choices: async () => {
      const [categories, tasks] = await Promise.all([
        http.get<CategoryResponse[]>(`${R}/chronicle/categories`),
        http.get<TaskResponse[]>(`${R}/commit/tasks?open=true`),
      ]);
      return { categories, tasks };
    },
    pauseGoal: async (goalId) => {
      await http.patch(`${R}/commit/goals/${goalId}`, { status: 'paused' });
    },
    putOnDay: async (taskId, date) => {
      await http.post(`${R}/commit/schedule`, { taskId, date });
    },
    dropTask: async (taskId) => {
      await http.patch(`${R}/commit/tasks/${taskId}`, { status: 'cancelled' });
    },
  };
}

const range = (from: string, to: string) => `?from=${from}&to=${to}`;
