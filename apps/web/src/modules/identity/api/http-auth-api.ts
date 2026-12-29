import { ApiError, createHttpClient } from '../../../shared/http/client';
import type { AuthApi, TokenResponse, User } from './auth-api';

const STORAGE_KEY = 'lesfric.refreshToken';
const USER_KEY = 'lesfric.user';

export function createHttpAuthApi(baseUrl: string): AuthApi {
  const http = createHttpClient(baseUrl);
  const listeners = new Set<() => void>();
  let accessToken: string | null = null;
  let inFlight: Promise<TokenResponse | null> | null = null;

  const accept = (res: TokenResponse) => {
    accessToken = res.accessToken;
    localStorage.setItem(STORAGE_KEY, res.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    return res;
  };

  const signedOut = () => {
    accessToken = null;
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(USER_KEY);
    for (const listener of listeners) listener();
  };

  // Refresh tokens are single-use, and reusing one revokes the session. The lock stops two
  // tabs from spending the same token; reading storage inside it picks up the newest one.
  const rotate = async (): Promise<TokenResponse | null> =>
    await navigator.locks.request('lesfric.refresh', async (): Promise<TokenResponse | null> => {
      const refreshToken = localStorage.getItem(STORAGE_KEY);
      if (!refreshToken) return null;
      try {
        return accept(await http.post<TokenResponse>('/sessions/refresh', { refreshToken }));
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 400)) {
          signedOut();
          return null;
        }
        throw err;
      }
    });

  const refresh = () => {
    inFlight ??= rotate().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY && e.newValue === null) signedOut();
  });

  const tokens = {
    get: () => accessToken,
    refresh: async () => (await refresh())?.accessToken ?? null,
  };
  const authed = createHttpClient(baseUrl, tokens);

  return {
    tokens,
    remembered: () => {
      const user = localStorage.getItem(USER_KEY);
      return user && localStorage.getItem(STORAGE_KEY) ? (JSON.parse(user) as User) : null;
    },
    restore: async (): Promise<User | null> => (await refresh())?.user ?? null,
    login: async (input) => accept(await http.post<TokenResponse>('/sessions', input)).user,
    register: async (input) => accept(await http.post<TokenResponse>('/users', input)).user,
    logout: async () => {
      try {
        await authed.delete('/sessions/current');
      } finally {
        signedOut();
      }
    },
    updateMe: async (patch) => {
      const user = await authed.patch<User>('/users/me', patch);
      // The access token carries the timezone, so it has to be replaced to take effect.
      return (await refresh())?.user ?? user;
    },
    changePassword: (input) => authed.put('/users/me/password', input),
    onSignedOut: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
