import type {
  GoalNotesResponse,
  GoalStatsResponse,
  TaskTotalsResponse,
  TimerResponse,
} from '@lesfric/contracts';
import type { HttpClient } from '../../../../shared/http/client';
import type { ChronicleApi } from './chronicle-api';

const H = '/reflect/chronicle';

export function createHttpChronicleApi(http: HttpClient): ChronicleApi {
  return {
    listCategories: () => http.get(`${H}/categories`),
    createCategory: (input) => http.post(`${H}/categories`, input),
    updateCategory: (id, patch) => http.patch(`${H}/categories/${id}`, patch),
    deleteCategory: (id) => http.delete(`${H}/categories/${id}`),

    listEntries: (from, to) => http.get(`${H}/entries?from=${from}&to=${to}`),
    createEntry: (input) => http.post(`${H}/entries`, input),
    updateEntry: (id, patch) => http.patch(`${H}/entries/${id}`, patch),
    deleteEntry: (id) => http.delete(`${H}/entries/${id}`),
    splitEntry: (id, at) => http.post(`${H}/entries/${id}/split`, { at }),
    resolveOverlaps: (keepId) => http.post(`${H}/entries/${keepId}/resolve-overlaps`),
    undoResolve: (undoId) => http.post(`${H}/overlap-undos/${undoId}`),

    getTimer: async () => (await http.get<TimerResponse>(`${H}/timer`)).entry,
    startTimer: (input) => http.post(`${H}/timer`, input),
    stopTimer: (input) => http.post(`${H}/timer/stop`, input),
    discardTimer: () => http.delete(`${H}/timer`),

    listOpenTasks: () => http.get('/reflect/commit/tasks?open=true'),
    listGoals: () => http.get('/reflect/commit/goals'),
    setGoalCategory: async (goalId, categoryId) => {
      await http.patch(`/reflect/commit/goals/${goalId}`, { categoryId });
    },
  };
}

/** Statistics for a goal, in the shape the Goal page charts take. */
export function createGoalStats(http: HttpClient) {
  return {
    available: true,
    taskTotals: async () => {
      const rows = await http.get<TaskTotalsResponse>(`${H}/task-totals`);
      return new Map(rows.map((r) => [r.taskId, r.minutes]));
    },
    notes: (goalId: string) => http.get<GoalNotesResponse>(`${H}/goals/${goalId}/notes`),
    load: (goalId: string, range: 'week' | 'month' | 'year' | 'all', offset: number) =>
      http.get<GoalStatsResponse>(
        `${H}/goals/${goalId}/stats?range=${range}&offset=${String(offset)}`,
      ),
  };
}
