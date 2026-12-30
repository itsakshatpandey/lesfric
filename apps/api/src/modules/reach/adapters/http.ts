import { connect } from 'node:http2';
import { Readable } from 'node:stream';
import type { Limiter } from './limiter.js';

const MAX_BYTES = 30 * 1024 * 1024;
const TIMEOUT_MS = 20_000;

const HOSTS = new Set([
  'boards-api.greenhouse.io',
  'api.lever.co',
  'api.ashbyhq.com',
  'www.amazon.jobs',
  'www.google.com',
  'jobs.apple.com',
  'jobs.uber.com',
  'careers.servicenow.com',
  'www.atlassian.com',
  'www.deshawindia.com',
  'www.ycombinator.com',
  'yc-oss.github.io',
  'himalayas.app',
  'remoteok.com',
  'remotive.com',
  'jobicy.com',
  'weworkremotely.com',
  'hn.algolia.com',
  'api.adzuna.com',
  'mcp.career-ops.org',
  'ntfy.sh',
  'careers.qualcomm.com',
  'careers.lamresearch.com',
]);
const SUFFIXES = ['.myworkdayjobs.com', '.oraclecloud.com', '.eightfold.ai'];

const allowed = (host: string) => HOSTS.has(host) || SUFFIXES.some((s) => host.endsWith(s));

export class HttpError extends Error {
  constructor(
    readonly status: number,
    host: string,
  ) {
    super(`${host} answered ${String(status)}`);
  }
}

export interface Request {
  /** Which queue of the limiter it waits in. */
  service: string;
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
}

/**
 * Workday's front door answers 429 to Node's HTTP/1.1 client, whatever the rate, but
 * accepts the same request over HTTP/2.
 */
function overHttp2(
  url: string,
  method: string,
  headers: Record<string, string>,
  body: string | undefined,
  signal: AbortSignal,
): Promise<Response> {
  const { origin, pathname, search } = new URL(url);
  return new Promise((resolve, reject) => {
    const session = connect(origin);
    session.on('error', reject);
    const stream = session.request(
      { ':method': method, ':path': pathname + search, ...headers },
      { signal },
    );
    stream.on('error', reject);
    stream.on('close', () => {
      session.close();
    });
    stream.on('response', (got) => {
      const out = new Headers();
      for (const [name, value] of Object.entries(got)) {
        if (!name.startsWith(':') && value !== undefined) out.set(name, String(value));
      }
      const status = got[':status'] ?? 502;
      // These statuses may not carry a body.
      const empty = status === 204 || status === 304;
      if (empty) stream.resume();
      resolve(
        new Response(empty ? null : (Readable.toWeb(stream) as ReadableStream), {
          status,
          headers: out,
        }),
      );
    });
    stream.end(body);
  });
}

/** Every request Reach makes goes through here: a known host, over https, at a polite rate. */
export class Http {
  constructor(private readonly limiter: Limiter) {}

  async text(url: string, options: Request): Promise<string> {
    const { host } = this.check(url);
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.limiter.run(options.service, host, () => this.once(url, options));
      } catch (err) {
        const status = err instanceof HttpError ? err.status : null;
        const passing =
          (status !== null && status >= 500) ||
          (status === null &&
            err instanceof Error &&
            /fetch failed|timeout|aborted/i.test(`${err.name} ${err.message}`));
        // The limiter has paused the service, so one more try waits as long as it was told to.
        if (attempt > 0 || !(passing || status === 429)) throw err;
        if (passing) await new Promise((done) => setTimeout(done, 2000));
      }
    }
  }

  async json<T = unknown>(url: string, options: Request): Promise<T> {
    const headers = { accept: 'application/json', ...options.headers };
    const text = await this.text(url, { ...options, headers });
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(`${new URL(url).host} sent something that isn't JSON`);
    }
  }

  private check(value: string): URL {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.port || !allowed(url.hostname)) {
      throw new Error(`Reach doesn't request ${url.hostname}`);
    }
    return url;
  }

  private async once(url: string, options: Request): Promise<string> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let target = url;
    // Redirects are followed by hand, so that they can't leave the known hosts.
    for (let hop = 0; hop < 4; hop++) {
      const method = options.method ?? 'GET';
      const headers = { 'user-agent': 'lesfric-reach/1.0', ...options.headers };
      const response = new URL(target).hostname.endsWith('.myworkdayjobs.com')
        ? await overHttp2(target, method, headers, options.body, signal)
        : await fetch(target, {
            method,
            redirect: 'manual',
            signal,
            headers,
            ...(options.body !== undefined && { body: options.body }),
          });
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        target = this.check(new URL(location, target).href).href;
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) {
          const wait = Number(response.headers.get('retry-after'));
          this.limiter.refuse(options.service, wait > 0 ? wait : null);
        }
        throw new HttpError(response.status, new URL(target).host);
      }
      return this.read(response, new URL(target).host);
    }
    throw new Error(`${new URL(url).host} redirected too often`);
  }

  private async read(response: Response, host: string): Promise<string> {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += (chunk as Uint8Array).length;
      if (size > MAX_BYTES) throw new Error(`${host} sent too much`);
      chunks.push(chunk as Uint8Array);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
}
