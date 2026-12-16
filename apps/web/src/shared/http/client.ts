export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface AccessTokens {
  get(): string | null;
  /** Obtains a new access token, or null if the user has to sign in again. */
  refresh(): Promise<string | null>;
}

export interface HttpClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  delete(path: string): Promise<void>;
}

async function toError(res: Response): Promise<ApiError> {
  try {
    const { error } = (await res.json()) as {
      error: { code: string; message: string; details?: unknown };
    };
    return new ApiError(res.status, error.code, error.message, error.details);
  } catch {
    return new ApiError(res.status, 'UNKNOWN', 'The server is not responding', undefined);
  }
}

/** A JSON client. With `tokens`, it sends the bearer token and retries once after a 401. */
export function createHttpClient(baseUrl: string, tokens?: AccessTokens): HttpClient {
  async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
    const attempt = async (token: string | null) => {
      try {
        return await fetch(baseUrl + path, {
          method,
          headers: {
            ...(body !== undefined && { 'content-type': 'application/json' }),
            ...(token && { authorization: `Bearer ${token}` }),
          },
          ...(body !== undefined && { body: JSON.stringify(body) }),
        });
      } catch {
        throw new ApiError(0, 'NETWORK', "Can't reach the server. Is the API running?", undefined);
      }
    };

    let res = await attempt(tokens ? (tokens.get() ?? (await tokens.refresh())) : null);
    if (res.status === 401 && tokens) {
      const fresh = await tokens.refresh();
      if (fresh) res = await attempt(fresh);
    }
    if (!res.ok) throw await toError(res);
    return (res.status === 204 ? undefined : await res.json()) as T;
  }

  return {
    get: (path) => send('GET', path),
    post: (path, body) => send('POST', path, body),
    put: (path, body) => send('PUT', path, body),
    patch: (path, body) => send('PATCH', path, body),
    delete: (path) => send<undefined>('DELETE', path),
  };
}
