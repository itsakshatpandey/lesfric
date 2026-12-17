import type { HttpClient } from '../../../../shared/http/client';
import type { CaptureApi, EntryFilter } from './capture-api';

const C = '/reflect/capture';

function query(filter: EntryFilter): string {
  const params = new URLSearchParams(Object.entries(filter)).toString();
  return params && `?${params}`;
}

export function createHttpCaptureApi(http: HttpClient): CaptureApi {
  return {
    listFeelingTypes: () => http.get(`${C}/feeling-types`),
    createFeelingType: (input) => http.post(`${C}/feeling-types`, input),
    updateFeelingType: (id, patch) => http.patch(`${C}/feeling-types/${id}`, patch),
    deleteFeelingType: (id) => http.delete(`${C}/feeling-types/${id}`),

    listFeelings: (filter) => http.get(`${C}/feelings${query(filter)}`),
    createFeeling: (input) => http.post(`${C}/feelings`, input),
    updateFeeling: (id, patch) => http.patch(`${C}/feelings/${id}`, patch),
    deleteFeeling: (id) => http.delete(`${C}/feelings/${id}`),

    listThoughts: (filter) => http.get(`${C}/thoughts${query(filter)}`),
    createThought: (input) => http.post(`${C}/thoughts`, input),
    updateThought: (id, patch) => http.patch(`${C}/thoughts/${id}`, patch),
    deleteThought: (id) => http.delete(`${C}/thoughts/${id}`),

    listEvents: () => http.get(`${C}/events`),
    getEvent: (id) => http.get(`${C}/events/${id}`),
    createEvent: (input) => http.post(`${C}/events`, input),
    updateEvent: (id, patch) => http.patch(`${C}/events/${id}`, patch),
    deleteEvent: (id) => http.delete(`${C}/events/${id}`),

    listJournals: (categoryId) => http.get(`${C}/journals?categoryId=${categoryId}`),
    listJournalsOn: (date) => http.get(`${C}/journals?from=${date}&to=${date}`),
    writeJournal: (categoryId, date, text) =>
      http.put(`${C}/journals/${categoryId}/${date}`, { text }),
    deleteJournal: (categoryId, date) => http.delete(`${C}/journals/${categoryId}/${date}`),

    listPlans: () => http.get(`${C}/plans`),
    writePlan: (date, text) => http.put(`${C}/plans/${date}`, { text }),
    deletePlan: (date) => http.delete(`${C}/plans/${date}`),

    listProgress: () => http.get(`${C}/progress`),
    createProgress: (input) => http.post(`${C}/progress`, input),
    updateProgress: (id, patch) => http.patch(`${C}/progress/${id}`, patch),
    deleteProgress: (id) => http.delete(`${C}/progress/${id}`),
  };
}
