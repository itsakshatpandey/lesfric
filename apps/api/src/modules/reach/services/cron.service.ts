import type { ReachMail } from '@lesfric/contracts';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { READS_SENIOR } from '../domain/judge.js';
import type { Summary } from '../domain/types.js';
import type { Notifier } from '../ports.js';
import type { ReachRepository } from '../repositories/reach.repository.js';
import type { FinderService } from './finder.service.js';
import type { JobsService } from './jobs.service.js';
import type { MailService } from './mail.service.js';
import type { RunsService } from './runs.service.js';
import type { UpgradeService } from './upgrade.service.js';

const CHECK_MS = 500_000;

export interface CronResult {
  skipped: boolean;
  summary: Summary | null;
  announced: number;
  problems: string[];
}

/** The scheduled run: find, then say what is new. It never asks an AI by itself. */
export class CronService {
  private running = false;

  constructor(
    private readonly repository: ReachRepository,
    private readonly runs: RunsService,
    private readonly upgrade: UpgradeService,
    private readonly finder: FinderService,
    private readonly jobs: JobsService,
    private readonly notifier: Notifier,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly webUrl: string,
    private readonly inbox: MailService,
  ) {}

  async run(): Promise<CronResult> {
    const result: CronResult = {
      skipped: false,
      summary: null,
      announced: 0,
      problems: [],
    };
    if (this.running) return { ...result, skipped: true };
    this.running = true;
    try {
      for (const userId of await this.repository.userIds()) {
        await this.forUser(await this.context(userId), result);
      }
    } finally {
      this.running = false;
    }
    return result;
  }

  /** Mail sent in by the user's script. */
  async mail(mail: ReachMail): Promise<{ suggestions: number; jobs: number }> {
    const totals = { suggestions: 0, jobs: 0 };
    for (const userId of await this.repository.userIds()) {
      const done = await this.inbox.receive(await this.context(userId), mail);
      totals.suggestions += done.suggestions;
      totals.jobs += done.jobs;
    }
    return totals;
  }

  /** There is no request here, so the timezone is the one last seen. */
  private async context(userId: string): Promise<RequestContext> {
    const state = await this.repository.state(userId, this.ids.next());
    return { userId, sessionId: 'reach-cron', timezone: state.timezone, requestId: 'reach-cron' };
  }

  private async forUser(ctx: RequestContext, result: CronResult) {
    // A part that fails is noted, and the next one still runs.
    const part = async (name: string, work: () => Promise<void>) => {
      try {
        await work();
      } catch (err) {
        result.problems.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    };
    await part('check', async () => {
      await this.upgrade.run(ctx);
      const deadline = new Date(this.clock.now().getTime() + CHECK_MS);
      result.summary = await this.finder.check(ctx, { deadline });
      if (!result.summary) result.skipped = true;
    });
    // Another run holds the lock and will say what is new.
    if (result.skipped) return;
    await part('notify', () => this.notify(ctx, result));
  }

  private async notify(ctx: RequestContext, result: CronResult) {
    const settings = await this.runs.settings(ctx);
    if (!settings.ntfyTopic) return;
    const fresh = (await this.jobs.list(ctx)).filter(
      (j) =>
        !j.closedAt &&
        j.stage === 'new' &&
        (j.verdict === 'match' ||
          (j.verdict === 'maybe' &&
            (j.fit?.level === 'strong' ||
              (j.top && j.fit?.level !== 'weak' && j.reasons[0] !== READS_SENIOR)))),
    );
    const heads = new Map(
      (await this.repository.listJobHeads(ctx.userId)).map((j) => [j.id, j.announcedAt]),
    );
    const news = fresh.filter((j) => !heads.get(j.id));
    if (!news.length) return;
    // The companies wanted most are named first.
    news.sort((a, b) => Number(b.top) - Number(a.top));
    const lines = news.slice(0, 5).map((j) => `${j.title}, ${j.companyName}`);
    await this.notifier.send(
      settings.ntfyTopic,
      news.length === 1 ? '1 new role' : `${String(news.length)} new roles`,
      lines.join('\n'),
      `${this.webUrl}/reach`,
    );
    const now = this.clock.now();
    for (const job of news) {
      await this.repository.updateJob(ctx.userId, job.id, { announcedAt: now });
    }
    result.announced += news.length;
  }
}
