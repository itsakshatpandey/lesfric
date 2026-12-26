import { ApiError, type AccessTokens, type HttpClient } from '../../../../shared/http/client';
import type { AlbumApi, Photo } from './album-api';

const A = '/reflect/album';

/** `tokens` is for the pictures themselves, which aren't the JSON that `http` speaks. */
export function createHttpAlbumApi(
  http: HttpClient,
  tokens: AccessTokens,
  baseUrl = '/api/v1',
): AlbumApi {
  async function raw(path: string, body?: File): Promise<Response> {
    const attempt = (token: string | null) =>
      fetch(baseUrl + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(body && { 'content-type': body.type }),
          ...(token && { authorization: `Bearer ${token}` }),
        },
        ...(body && { body }),
      });
    let res = await attempt(tokens.get() ?? (await tokens.refresh()));
    if (res.status === 401) {
      const fresh = await tokens.refresh();
      if (fresh) res = await attempt(fresh);
    }
    if (!res.ok) {
      const error = (await res.json().catch(() => null)) as { error?: { message: string } } | null;
      const message =
        res.status === 413 ? 'That picture is over 20 MB' : (error?.error?.message ?? null);
      throw new ApiError(res.status, 'UNKNOWN', message ?? 'The server is not responding', null);
    }
    return res;
  }

  return {
    list: (kind, targetId) => http.get(`${A}/photos?kind=${kind}&targetId=${targetId}`),
    day: (date) => http.get(`${A}/days/${date}`),
    add: async (kind, targetId, file, date) => {
      const query = `kind=${kind}&targetId=${targetId}${date ? `&date=${date}` : ''}`;
      return (await (await raw(`${A}/photos?${query}`, file)).json()) as Photo;
    },
    file: async (id) => (await raw(`${A}/photos/${id}/file`)).blob(),
    delete: (id) => http.delete(`${A}/photos/${id}`),
  };
}
