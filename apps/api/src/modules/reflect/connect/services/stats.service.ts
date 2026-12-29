import type { ConnectStatsQuery, ConnectStatsResponse } from '@lesfric/contracts';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import {
  addDays,
  periodAndPrevious,
  startOfDayInZone,
  todayIn,
} from '../../../../shared/time/dates.js';
import { NEW_FEELINGS_SINCE, NEW_SINCE } from '../../../../shared/time/new-since.js';
import type { CaptureApi } from '../../capture/index.js';
import type { ChronicleApi } from '../../chronicle/index.js';
import { computeStats } from '../domain/stats.js';
import type { PersonRepository } from '../repositories/connect.repository.js';
import type { MeetingSource } from './meetings.js';

export class ConnectStatsService {
  constructor(
    private readonly people: PersonRepository,
    private readonly meetings: MeetingSource,
    private readonly chronicle: ChronicleApi,
    private readonly capture: CaptureApi,
    private readonly clock: Clock,
  ) {}

  async compute(
    ctx: RequestContext,
    { range, offset }: ConnectStatsQuery,
  ): Promise<ConnectStatsResponse> {
    const now = this.clock.now();
    const today = todayIn(ctx.timezone, this.clock);
    const { current, previous } =
      range === 'all' || range === 'new'
        ? {
            current: { from: range === 'new' ? NEW_SINCE : '1970-01-01', to: today },
            previous: null,
          }
        : periodAndPrevious(range, offset, today);
    const start = (day: string) => startOfDayInZone(day, ctx.timezone);
    const from = start(current.from);
    const to = new Date(Math.min(now.getTime() + 1, start(addDays(current.to, 1)).getTime()));

    // The period is compared with the one before, and habits are judged on the year up to it.
    const yearBefore = addDays(current.to, -365);
    const earliest = previous && previous.from < yearBefore ? previous.from : yearBefore;
    const since = start(current.from < earliest ? current.from : earliest);
    const inRange = { from, to };

    const [people, meetings, entries, categories, feelings, thoughts] = await Promise.all([
      this.people.list(ctx.userId),
      this.meetings.all(ctx, { since }),
      this.chronicle.listEntries(ctx, { from }),
      this.chronicle.categories(ctx),
      this.capture.listFeelings(ctx.userId, {
        from: range === 'new' ? start(NEW_FEELINGS_SINCE) : from,
        to,
      }),
      this.capture.listThoughts(ctx.userId, inRange),
    ]);

    const tracked = entries.map((e) => ({ start: e.start, end: e.end ?? now }));
    // Every timed meeting counts as time together, but only as far as it was tracked.
    const spans = meetings.flatMap((m) => m.span ?? []);
    const together = tracked.flatMap((t) =>
      spans.flatMap((s) => {
        const start = Math.max(t.start.getTime(), s.start.getTime());
        const end = Math.min(t.end.getTime(), s.end.getTime());
        return end > start ? [{ start: new Date(start), end: new Date(end) }] : [];
      }),
    );

    return computeStats({
      today: current.to,
      recentFrom: NEW_SINCE,
      firstDay: current.from,
      previous,
      now,
      timezone: ctx.timezone,
      people,
      meetings,
      tracked,
      together,
      feelings,
      thoughts,
      categories: [...categories, { id: null, name: 'No category', color: null }],
    });
  }
}
