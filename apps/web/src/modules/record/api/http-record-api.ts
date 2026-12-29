import { ApiError, type AccessTokens, type HttpClient } from '../../../shared/http/client';
import type { RecordApi } from './record-api';

const R = '/record';

/** `tokens` is for images and PDFs, which aren't the JSON that `http` speaks. */
export function createHttpRecordApi(
  http: HttpClient,
  tokens: AccessTokens,
  baseUrl = '/api/v1',
): RecordApi {
  async function raw(path: string, init: { method?: string; body?: Blob } = {}): Promise<Response> {
    const attempt = (token: string | null) =>
      fetch(baseUrl + path, {
        method: init.method ?? 'GET',
        headers: {
          ...(init.body && { 'content-type': init.body.type }),
          ...(token && { authorization: `Bearer ${token}` }),
        },
        ...(init.body && { body: init.body }),
      });
    let res = await attempt(tokens.get() ?? (await tokens.refresh()));
    if (res.status === 401) {
      const fresh = await tokens.refresh();
      if (fresh) res = await attempt(fresh);
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { message: string } } | null;
      throw new ApiError(
        res.status,
        'UNKNOWN',
        body?.error?.message ?? 'The server is not responding',
        undefined,
      );
    }
    return res;
  }

  return {
    listNotes: () => http.get(`${R}/notes`),
    getNote: (id) => http.get(`${R}/notes/${id}`),
    createNote: (input) => http.post(`${R}/notes`, input),
    updateNote: (id, patch) => http.patch(`${R}/notes/${id}`, patch),
    deleteNote: (id, strategy) => http.delete(`${R}/notes/${id}?strategy=${strategy}`),
    listVersions: (id) => http.get(`${R}/notes/${id}/versions`),
    uploadImage: async (id, file) => {
      const res = await raw(`${R}/notes/${id}/assets`, { method: 'POST', body: file });
      return ((await res.json()) as { id: string }).id;
    },
    getImage: async (id) => (await raw(`${R}/assets/${id}`)).blob(),
    exportPdf: async (id, children) =>
      (await raw(`${R}/notes/${id}/pdf?children=${String(children)}`)).blob(),

    listJobs: () => http.get(`${R}/jobs`),
    getJob: (id) => http.get(`${R}/jobs/${id}`),
    createJob: (input) => http.post(`${R}/jobs`, input),
    applyJob: (id, input) => http.post(`${R}/jobs/${id}/apply`, input),
    replyToJob: (id, reply) => http.post(`${R}/jobs/${id}/reply`, { reply }),
    discardJob: (id) => http.delete(`${R}/jobs/${id}`),

    cardSession: () => http.get(`${R}/cards/session`),
    reviewCard: (id, rating) => http.post(`${R}/cards/${id}/review`, { rating }),
    editCard: (id, patch) => http.patch(`${R}/cards/${id}`, patch),
    deleteCard: (id) => http.delete(`${R}/cards/${id}`),
    revision: (id) => http.get(`${R}/notes/${id}/revision`),
  };
}
