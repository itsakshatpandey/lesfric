import { ApiError, type AccessTokens, type HttpClient } from '../../../shared/http/client';
import type { ReachApi } from './reach-api';

const R = '/reach';

/** `tokens` is for the PDF, which isn't the JSON that `http` speaks. */
export function createHttpReachApi(
  http: HttpClient,
  tokens: AccessTokens,
  baseUrl = '/api/v1',
): ReachApi {
  async function file(path: string): Promise<{ blob: Blob; name: string }> {
    const attempt = (token: string | null) =>
      fetch(baseUrl + path, {
        headers: { ...(token && { authorization: `Bearer ${token}` }) },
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
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1];
    return { blob: await res.blob(), name: name ?? 'resume.pdf' };
  }

  return {
    state: () => http.get(`${R}/state`),
    check: () => http.post(`${R}/check`),
    think: () => http.post(`${R}/think`),
    jobs: () => http.get(`${R}/jobs`),
    job: (id) => http.get(`${R}/jobs/${id}`),
    addJob: (input) => http.post(`${R}/jobs`, input),
    patchJob: (id, patch) => http.patch(`${R}/jobs/${id}`, patch),
    comparePrompt: (id) => http.get(id ? `${R}/jobs/${id}/fit/prompt` : `${R}/compare/prompt`),
    compareReply: (reply) => http.post(`${R}/compare/reply`, { reply }),
    resumePrompt: (id) => http.get(`${R}/jobs/${id}/resume/prompt`),
    makeResume: (id, from) => http.post(`${R}/jobs/${id}/resume`, from),
    patchResume: (id, patch) => http.patch(`${R}/resumes/${id}`, patch),
    pdf: (id) => file(`${R}/resumes/${id}/pdf`),
    previewPdf: () => file(`${R}/profile/pdf`),
    companies: () => http.get(`${R}/companies`),
    addCompany: (input) => http.post(`${R}/companies`, input),
    patchCompany: (id, patch) => http.patch(`${R}/companies/${id}`, patch),
    deleteCompany: (id) => http.delete(`${R}/companies/${id}`),
    addStarters: () => http.post(`${R}/companies/starters`),
    profile: () => http.get(`${R}/profile`),
    saveProfile: (profile) => http.put(`${R}/profile`, profile),
    importPrompt: (text) => http.post(`${R}/profile/import/prompt`, { text }),
    importProfile: (text, reply) => http.post(`${R}/profile/import`, { text, reply }),
    skills: () => http.get(`${R}/skills`),
    markSkill: (mark) => http.put(`${R}/skills/mark`, mark),
    settings: () => http.get(`${R}/settings`),
    saveSettings: (settings) => http.put(`${R}/settings`, settings),
    suggestions: () => http.get(`${R}/suggestions`),
    answerSuggestion: (id, answer) => http.post(`${R}/suggestions/${id}`, answer),
  };
}
