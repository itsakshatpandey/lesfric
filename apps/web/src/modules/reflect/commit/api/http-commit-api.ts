import type { HttpClient } from '../../../../shared/http/client';
import type { CommitApi, WriteOptions } from './commit-api';

const G = '/reflect/commit/goals';
const T = '/reflect/commit/tasks';
const q = (options?: WriteOptions) => (options?.clamp ? '?onDeadlineConflict=clamp' : '');

export function createHttpCommitApi(http: HttpClient): CommitApi {
  return {
    listGoals: (filter) => http.get(filter?.isRoot ? `${G}?isRoot=true` : G),
    getGoal: (id) => http.get(`${G}/${id}`),
    getTree: (id) => http.get(`${G}/${id}/tree?include=tasks`),
    createGoal: (input) => http.post(G, input),
    updateGoal: (id, patch, options) => http.patch(`${G}/${id}${q(options)}`, patch),
    deleteGoal: (id, strategy) => http.delete(`${G}/${id}?strategy=${strategy}`),
    convertGoalToTask: (id) => http.post(`${G}/${id}/convert-to-task`),

    listTasks: (goalId) => http.get(`${G}/${goalId}/tasks`),
    createTask: (goalId, input) => http.post(`${G}/${goalId}/tasks`, input),
    updateTask: (id, patch, options) => http.patch(`${T}/${id}${q(options)}`, patch),
    deleteTask: (id) => http.delete(`${T}/${id}`),
    convertTaskToGoal: (id) => http.post(`${T}/${id}/convert-to-goal`),

    listCompletions: (taskId, from, to) =>
      http.get(`${T}/${taskId}/completions?from=${from}&to=${to}`),
    complete: (taskId, date) => http.post(`${T}/${taskId}/completions`, { date }),
    uncomplete: (taskId, date) => http.delete(`${T}/${taskId}/completions/${date}`),
  };
}
