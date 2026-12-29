import type { HttpClient } from '../../../../shared/http/client';
import type { CommitApi, WriteOptions } from './commit-api';

const G = '/reflect/commit/goals';
const T = '/reflect/commit/tasks';
const S = '/reflect/commit/schedule';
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

    listTasks: (goalId) => http.get(goalId ? `${G}/${goalId}/tasks` : `${T}?unparented=true`),
    listSubtreeTasks: (goalId) => http.get(`${G}/${goalId}/tasks?scope=subtree`),
    createTask: (goalId, input) => http.post(goalId ? `${G}/${goalId}/tasks` : T, input),
    updateTask: (id, patch, options) => http.patch(`${T}/${id}${q(options)}`, patch),
    deleteTask: (id) => http.delete(`${T}/${id}`),
    convertTaskToGoal: (id) => http.post(`${T}/${id}/convert-to-goal`),

    listAllTasks: () => http.get(T),
    listOpenTasks: () => http.get(`${T}?open=true`),
    listCompletedOn: (date) => http.get(`${T}?completedOn=${date}`),
    calendar: (from, to) => http.get(`${S}?from=${from}&to=${to}`),
    schedule: (input) => http.post(S, input),
    reschedule: (id, patch) => http.patch(`${S}/${id}`, patch),
    unschedule: (id) => http.delete(`${S}/${id}`),

    listCompletions: (taskId, from, to) =>
      http.get(`${T}/${taskId}/completions?from=${from}&to=${to}`),
    complete: (taskId, date) => http.post(`${T}/${taskId}/completions`, { date }),
    uncomplete: (taskId, date) => http.delete(`${T}/${taskId}/completions/${date}`),
  };
}
