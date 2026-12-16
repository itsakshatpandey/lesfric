import type { Logger } from '../logger.js';
import type { Clock } from '../time/clock.js';

export interface Job {
  readonly name: string;
  readonly intervalMs: number;
  readonly runOnStart: boolean;
  run(): Promise<void>;
}

export class Scheduler {
  private readonly jobs: Job[] = [];
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly running = new Map<string, Promise<void>>();

  constructor(
    private readonly logger: Logger,
    private readonly clock: Clock,
  ) {}

  register(...jobs: Job[]): void {
    this.jobs.push(...jobs);
  }

  start(): void {
    for (const job of this.jobs) {
      if (job.runOnStart) this.tick(job);
      this.timers.push(
        setInterval(() => {
          this.tick(job);
        }, job.intervalMs),
      );
    }
  }

  /** Stops the timers and waits for any job that is mid-run. */
  async stop(): Promise<void> {
    for (const timer of this.timers.splice(0)) clearInterval(timer);
    await Promise.all(this.running.values());
  }

  private tick(job: Job): void {
    if (this.running.has(job.name)) return;
    const startedAt = this.clock.now().getTime();
    const run = (async () => {
      try {
        await job.run();
        const durationMs = this.clock.now().getTime() - startedAt;
        this.logger.debug({ job: job.name, durationMs }, 'job finished');
      } catch (err) {
        this.logger.error({ err, job: job.name }, 'job failed');
      }
    })().finally(() => this.running.delete(job.name));
    this.running.set(job.name, run);
  }
}
