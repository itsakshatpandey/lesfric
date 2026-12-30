import type { EntryResponse } from '@lesfric/contracts';
import type { HttpClient } from '../../../shared/http/client';
import type { CollectApi } from './collect-api';

const C = '/collect';

export function createHttpCollectApi(http: HttpClient): CollectApi {
  return {
    day: (date) => http.get(`${C}/day?date=${date}`),
    entryTask: async (date, entryId) => {
      const entries = await http.get<EntryResponse[]>(
        `/reflect/chronicle/entries?from=${date}&to=${date}`,
      );
      return entries.find((e) => e.id === entryId)?.task?.id ?? null;
    },
    linkTask: (entryId, taskId) => http.patch(`/reflect/chronicle/entries/${entryId}`, { taskId }),
    approve: (input) => http.post(`${C}/approve`, input),
    interaction: (input) => http.post(`${C}/interaction`, input),
    applyFocus: (input) => http.post(`${C}/focus`, input),
    discard: (input) => http.post(`${C}/discard`, input),
    restore: (id) => http.delete(`${C}/discarded/${id}`),
    setActivity: (input) => http.put(`${C}/activity`, input),
    deleteActivity: (id) => http.delete(`${C}/activity/${id}`),
    stop: (device, at) => http.post(`${C}/stop`, { device, ...(at && { at }) }),
    start: (input) => http.put(`${C}/start`, input),
    cutEntry: (entryId, end) => http.patch(`/reflect/chronicle/entries/${entryId}`, { end }),
    allow: (input) => http.put(`${C}/allow`, input),
    rules: () => http.get(`${C}/rules`),
    saveRule: (input) => http.put(`${C}/rules`, input),
    deleteRule: (id) => http.delete(`${C}/rules/${id}`),
    apps: () => http.get(`${C}/apps`),
    settings: () => http.get(`${C}/settings`),
    saveSettings: (settings) => http.put(`${C}/settings`, settings),
  };
}
