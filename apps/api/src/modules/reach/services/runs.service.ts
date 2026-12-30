import type { ReachState } from '@lesfric/contracts';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { todayIn } from '../../../shared/time/dates.js';
import { hiddenNow } from '../domain/judge.js';
import { DEFAULT_SETTINGS, type Settings, type Usage } from '../domain/types.js';
import type { ReachRepository } from '../repositories/reach.repository.js';
import type { CompaniesService } from './companies.service.js';

export class RunsService {
  constructor(
    private readonly repository: ReachRepository,
    private readonly companies: CompaniesService,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly aiEnabled: boolean,
  ) {}

  /** The user's settings. The first call also copies the company catalogue. */
  async settings(ctx: RequestContext): Promise<Settings> {
    const found = await this.repository.getSettings(ctx.userId);
    if (found) return found;
    // Companies first: saved settings are what says the first use is done.
    await this.companies.addStarters(ctx);
    await this.repository.saveSettings(ctx.userId, this.ids.next(), DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }

  async saveSettings(ctx: RequestContext, settings: Settings): Promise<Settings> {
    await this.settings(ctx);
    await this.repository.saveSettings(ctx.userId, this.ids.next(), settings);
    return settings;
  }

  async usage(ctx: RequestContext): Promise<Usage> {
    const state = await this.repository.state(ctx.userId, this.ids.next());
    const date = todayIn(ctx.timezone, this.clock);
    return state.usage.date === date
      ? state.usage
      : { date, scoreCalls: 0, resumes: 0, autoResumes: 0 };
  }

  async state(ctx: RequestContext): Promise<ReachState> {
    const settings = await this.settings(ctx);
    const state = await this.repository.state(ctx.userId, this.ids.next());
    if (state.timezone !== ctx.timezone) {
      await this.repository.patchState(ctx.userId, { timezone: ctx.timezone });
    }
    const companies = await this.repository.listCompanies(ctx.userId);
    const watched = companies.filter((c) => c.enabled && c.source.kind !== 'manual');
    const read = watched.filter((c) => c.lastCheckedAt).length;
    const profile = await this.repository.getProfile(ctx.userId);
    const now = this.clock.now();
    return {
      checking: !!state.checkingUntil && state.checkingUntil > now,
      lastCheckAt: state.lastCheckAt?.toISOString() ?? null,
      lastSummary: state.lastSummary,
      firstLook: read < watched.length ? { read, total: watched.length } : null,
      notes: state.notes,
      ai: {
        enabled: this.aiEnabled,
        pausedUntil:
          state.aiPausedUntil && state.aiPausedUntil > now
            ? state.aiPausedUntil.toISOString()
            : null,
        error: state.aiError,
        waiting: (await this.repository.fitQueue(ctx.userId)).filter(
          (j) => j.stage === 'shortlisted' || !hiddenNow(j, settings, now),
        ).length,
        usage: await this.usage(ctx),
      },
      failing: watched.filter((c) => c.lastError).length,
      profileReady: !!profile && profile.items.length > 0,
    };
  }
}
