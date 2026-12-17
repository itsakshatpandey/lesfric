import type { ConnectStatsResponse, StatsQuery } from '@lesfric/contracts';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { addDays, startOfDayInZone, todayIn } from '../../../../shared/time/dates.js';
import type { CaptureApi } from '../../capture/index.js';
import type { ChronicleApi } from '../../chronicle/index.js';
import { computeStats } from '../domain/stats.js';
import type { PersonRepository } from '../repositories/connect.repository.js';
import type { MeetingSource } from './meetings.js';

const DAYS = { week: 7, month: 30, year: 365 };

export class ConnectStatsService {
  constructor(
    private readonly people: PersonRepository,
    private readonly meetings: MeetingSource,
    private readonly chronicle: ChronicleApi,
    private readonly capture: CaptureApi,
    private readonly clock: Clock,
  ) {}

  async compute(ctx: RequestContext, { range }: StatsQuery): Promise<ConnectStatsResponse> {
    const now = this.clock.now();
    const today = todayIn(ctx.timezone, this.clock);
    const days = DAYS[range];
    const from = startOfDayInZone(addDays(today, 1 - days), ctx.timezone);

    const [people, meetings, entries, categories, feelings, thoughts] = await Promise.all([
      this.people.list(ctx.userId),
      this.meetings.all(ctx),
      this.chronicle.listEntries(ctx, { from }),
      this.chronicle.categories(ctx),
      this.capture.listFeelings(ctx.userId),
      this.capture.listThoughts(ctx.userId),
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
      today,
      days,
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
