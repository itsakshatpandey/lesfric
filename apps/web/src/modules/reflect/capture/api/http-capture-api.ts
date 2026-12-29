import type { HttpClient } from '../../../../shared/http/client';
import type { CaptureApi } from './capture-api';

const C = '/reflect/capture';

function query(filter: object): string {
  const set = Object.entries(filter).filter(([, value]) => value !== undefined);
  const params = new URLSearchParams(set.map(([key, value]) => [key, String(value)])).toString();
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

    listEvents: (filter = {}) => http.get(`${C}/events${query(filter)}`),
    getEvent: (id) => http.get(`${C}/events/${id}`),
    createEvent: (input) => http.post(`${C}/events`, input),
    updateEvent: (id, patch) => http.patch(`${C}/events/${id}`, patch),
    deleteEvent: (id) => http.delete(`${C}/events/${id}`),

    listJournals: (categoryId, limit, before) =>
      http.get(`${C}/journals${query({ categoryId, limit, before })}`),
    listJournalsOn: (date) => http.get(`${C}/journals?from=${date}&to=${date}`),
    writeJournal: (categoryId, date, text) =>
      http.put(`${C}/journals/${categoryId}/${date}`, { text }),
    deleteJournal: (categoryId, date) => http.delete(`${C}/journals/${categoryId}/${date}`),

    listDayMarks: (from, to) => http.get(`${C}/day-marks${query({ from, to })}`),
    writeDayMark: (date, mark) => http.put(`${C}/day-marks/${date}`, mark),
    deleteDayMark: (date) => http.delete(`${C}/day-marks/${date}`),
    listPlans: (filter) => http.get(`${C}/plans${query(filter)}`),
    writePlan: (date, text) => http.put(`${C}/plans/${date}`, { text }),
    deletePlan: (date) => http.delete(`${C}/plans/${date}`),

    listProgress: (range) => http.get(`${C}/progress${query(range ?? {})}`),
    createProgress: (input) => http.post(`${C}/progress`, input),
    updateProgress: (id, patch) => http.patch(`${C}/progress/${id}`, patch),
    deleteProgress: (id) => http.delete(`${C}/progress/${id}`),
  };
}
