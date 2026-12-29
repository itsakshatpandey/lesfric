import { MAX_BATCH, type BatchResponse } from '@lesfric/contracts';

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

function errorFrom(status: number, body: unknown): ApiError {
  const error = (body as { error?: { code: string; message: string; details?: unknown } } | null)
    ?.error;
  return error
    ? new ApiError(status, error.code, error.message, error.details)
    : new ApiError(status, 'UNKNOWN', 'The server is not responding', undefined);
}

async function toError(res: Response): Promise<ApiError> {
  return errorFrom(res.status, await res.json().catch(() => null));
}

/**
 * Lists that seldom change. They are asked for one by one, not in a batch, so that the browser
 * can say which copy it has and be told "304, unchanged" instead of being sent it again.
 */
const REVALIDATED =
  /^\/reflect\/(commit\/(tasks|goals)|chronicle\/categories|capture\/feeling-types)(\?|$)/;

interface Queued {
  path: string;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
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

  // Reads asked for at the same moment, which is what opening a page does, go in one request.
  let queue: Queued[] = [];
  async function sendTogether(reads: Queued[]): Promise<void> {
    try {
      const [first, ...rest] = reads;
      if (first && rest.length === 0) {
        first.resolve(await send('GET', first.path));
        return;
      }
      const paths = reads.map((r) => r.path);
      const answers = await send<BatchResponse>('POST', '/batch', { paths });
      reads.forEach((read, i) => {
        const answer = answers[i];
        if (answer && answer.status < 400) read.resolve(answer.body);
        else read.reject(errorFrom(answer?.status ?? 0, answer?.body));
      });
    } catch (error) {
      for (const read of reads) read.reject(error);
    }
  }
  function batched(path: string): Promise<unknown> {
    // Signing in and its like are on their own.
    if (!path.startsWith('/reflect/') || REVALIDATED.test(path)) return send('GET', path);
    return new Promise((resolve, reject) => {
      if (queue.length === 0) {
        setTimeout(() => {
          const reads = queue;
          queue = [];
          for (let i = 0; i < reads.length; i += MAX_BATCH) {
            void sendTogether(reads.slice(i, i + MAX_BATCH));
          }
        });
      }
      queue.push({ path, resolve, reject });
    });
  }

  // Several parts of a page often want the same thing at the same moment: they share one request.
  const reading = new Map<string, Promise<unknown>>();
  function get<T>(path: string): Promise<T> {
    let running = reading.get(path) as Promise<T> | undefined;
    if (!running) {
      running = (batched(path) as Promise<T>).finally(() => {
        if (reading.get(path) === running) reading.delete(path);
      });
      reading.set(path, running);
    }
    return running;
  }
  /** After a write, a read that started before it must not be handed out again. */
  async function write<T>(method: string, path: string, body?: unknown): Promise<T> {
    reading.clear();
    try {
      return await send<T>(method, path, body);
    } finally {
      reading.clear();
    }
  }

  return {
    get,
    post: (path, body) => write('POST', path, body),
    put: (path, body) => write('PUT', path, body),
    patch: (path, body) => write('PATCH', path, body),
    delete: (path) => write<undefined>('DELETE', path),
  };
}
