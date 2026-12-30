const RATES: Record<string, number> = {
  greenhouse: 334,
  lever: 1000,
  ashby: 250,
  yc: 3000,
  workday: 500,
  oracle: 500,
  eightfold: 2000,
  map: 1200,
};
/** Also held across all hosts: Workday's companies share one front door. */
const TOGETHER: Record<string, number> = { workday: 334 };
/** At most this many hosts of the per-company services at once. */
const HOSTS = 10;
const PER_HOST = new Set(['workday', 'oracle', 'eightfold']);

export class ServiceStopped extends Error {}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** One queue per service, shared by every company on it. */
export class Limiter {
  private readonly next = new Map<string, number>();
  private readonly pausedUntil = new Map<string, number>();
  private readonly refused = new Map<string, number>();
  private readonly busy = new Map<string, number>();
  private readonly waiting: (() => void)[] = [];

  /** Called at the start of each check. */
  reset(): void {
    this.refused.clear();
    this.pausedUntil.clear();
  }

  /** Services that refused twice and are left alone until the next check. */
  stopped(): string[] {
    return [...this.refused].filter(([, n]) => n >= 2).map(([name]) => name);
  }

  async run<T>(service: string, host: string, task: () => Promise<T>): Promise<T> {
    const queue = PER_HOST.has(service) || !RATES[service] ? `${service}:${host}` : service;
    if (PER_HOST.has(service)) await this.takeHost(host);
    try {
      for (;;) {
        if ((this.refused.get(service) ?? 0) >= 2) {
          throw new ServiceStopped(`${service} refused requests, so it waits for the next check`);
        }
        const now = Date.now();
        const at = Math.max(
          now,
          this.next.get(queue) ?? 0,
          this.next.get(service) ?? 0,
          this.pausedUntil.get(service) ?? 0,
        );
        this.next.set(queue, at + (RATES[service] ?? 1000));
        if (TOGETHER[service]) this.next.set(service, at + TOGETHER[service]);
        if (at > now) await sleep(at - now);
        // A refusal may have arrived while this one waited its turn.
        if ((this.pausedUntil.get(service) ?? 0) <= Date.now()) break;
      }
      return await task();
    } finally {
      if (PER_HOST.has(service)) this.releaseHost(host);
    }
  }

  /** Pauses the whole service after a 429. */
  refuse(service: string, retryAfterSeconds: number | null): void {
    // Requests already in flight when it started refusing count once.
    if ((this.pausedUntil.get(service) ?? 0) > Date.now()) return;
    this.refused.set(service, (this.refused.get(service) ?? 0) + 1);
    this.pausedUntil.set(service, Date.now() + Math.min(retryAfterSeconds ?? 60, 300) * 1000);
  }

  private async takeHost(host: string) {
    while (!this.busy.has(host) && this.busy.size >= HOSTS) {
      await new Promise<void>((done) => this.waiting.push(done));
    }
    this.busy.set(host, (this.busy.get(host) ?? 0) + 1);
  }

  private releaseHost(host: string) {
    const left = (this.busy.get(host) ?? 1) - 1;
    if (left > 0) this.busy.set(host, left);
    else {
      this.busy.delete(host);
      for (const done of this.waiting.splice(0)) done();
    }
  }
}
