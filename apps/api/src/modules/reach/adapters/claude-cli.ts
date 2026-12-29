import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ThinkerError, type Thinker } from '../ports.js';

const TIMEOUT_MS = 180_000;
const MAX_OUTPUT = 5 * 1024 * 1024;

const failure = (message: string) =>
  new ThinkerError(
    message.slice(0, 300),
    /usage limit|rate.?limit|hit your limit|\b429\b|overloaded/i.test(message)
      ? 'limit'
      : /authenticat|oauth|token.*(expired|invalid)|invalid api key|\b401\b|not logged in|\/login/i.test(
            message,
          )
        ? 'auth'
        : 'other',
  );

/** Runs Claude Code headless, with no tools and nothing of the server's environment. */
export class ClaudeCli implements Thinker {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    readonly enabled: boolean,
    private readonly bin: string,
    private readonly model: string,
  ) {}

  /** One call at a time. */
  ask(input: { system: string; prompt: string; schema: object }): Promise<unknown> {
    const next = this.queue.then(() => this.run(input));
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async run({
    system,
    prompt,
    schema,
  }: {
    system: string;
    prompt: string;
    schema: object;
  }) {
    const cwd = await mkdtemp(join(tmpdir(), 'reach-'));
    try {
      return await this.once(cwd, prompt, [
        '-p',
        '--output-format',
        'json',
        '--tools',
        '',
        '--strict-mcp-config',
        '--setting-sources',
        '',
        '--no-session-persistence',
        '--model',
        this.model,
        '--system-prompt',
        system,
        '--json-schema',
        JSON.stringify(schema),
      ]);
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }

  private once(cwd: string, prompt: string, args: string[]): Promise<unknown> {
    const env: Record<string, string> = {};
    // The database address and the signing secret never reach it.
    for (const key of ['PATH', 'HOME', 'CLAUDE_CODE_OAUTH_TOKEN']) {
      const value = process.env[key];
      if (value) env[key] = value;
    }
    return new Promise((resolve, reject) => {
      const child = spawn(this.bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), TIMEOUT_MS);
      child.stdout.on('data', (d: Buffer) => {
        out += d.toString();
        if (out.length > MAX_OUTPUT) child.kill('SIGKILL');
      });
      child.stderr.on('data', (d: Buffer) => (err = (err + d.toString()).slice(-2000)));
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(new ThinkerError(`Claude couldn't be started: ${e.message}`));
      });
      child.on('close', (code, signal) => {
        clearTimeout(timer);
        if (signal) {
          reject(new ThinkerError('Claude took too long to answer'));
          return;
        }
        let reply: Record<string, unknown>;
        try {
          reply = JSON.parse(out) as Record<string, unknown>;
        } catch {
          reject(failure(err || out || `Claude exited with ${String(code)}`));
          return;
        }
        if (reply['is_error'] || code !== 0) {
          const status = String((reply['api_error_status'] as number | undefined) ?? '');
          reject(
            failure(
              `${typeof reply['result'] === 'string' ? reply['result'] : err} ${status}`.trim(),
            ),
          );
          return;
        }
        if (reply['structured_output'] === undefined) {
          reject(new ThinkerError("Claude's answer wasn't in the expected shape"));
          return;
        }
        resolve(reply['structured_output']);
      });
      // It may close its input early when it fails; that is reported by 'close'.
      child.stdin.on('error', () => undefined);
      child.stdin.end(prompt);
    });
  }
}
