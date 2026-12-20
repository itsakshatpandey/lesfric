import type { OnThisDayResponse, WorriesResponse } from '@lesfric/contracts';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import {
  addDays,
  startOfDayInZone,
  todayIn,
  type DateString,
} from '../../../../shared/time/dates.js';
import type {
  FeelingRepository,
  FeelingTypeRepository,
} from '../repositories/capture.repository.js';
import type {
  EventRepository,
  PlanRepository,
  ProgressRepository,
} from '../repositories/records.repository.js';

const MONTHS_AGO = [1, 3, 6, 12, 24];
const LINES = 4;

/** The same day of the month, `n` months earlier, or null where that day doesn't exist. */
function monthsBefore(date: DateString, n: number): DateString | null {
  const [y = 0, m = 1, day = 1] = date.split('-').map(Number);
  const then = new Date(Date.UTC(y, m - 1 - n, day));
  return then.getUTCDate() === day ? then.toISOString().slice(0, 10) : null;
}

/** Old records brought back on the day page. */
export class LookBackService {
  constructor(
    private readonly types: FeelingTypeRepository,
    private readonly feelings: FeelingRepository,
    private readonly events: EventRepository,
    private readonly plans: PlanRepository,
    private readonly progress: ProgressRepository,
    private readonly clock: Clock,
  ) {}

  async onThisDay(ctx: RequestContext, date: DateString): Promise<OnThisDayResponse> {
    const names = await this.typeNames(ctx);
    const found = await Promise.all(
      MONTHS_AGO.map(async (months) => {
        const then = monthsBefore(date, months);
        if (!then) return null;
        const day = { from: then, to: then };
        const span = this.span(ctx, then, then);
        const [plans, events, progress, feelings] = await Promise.all([
          this.plans.list(ctx.userId, day),
          this.events.list(ctx.userId, span),
          this.progress.list(ctx.userId, { range: day }),
          this.feelings.list(ctx.userId, span),
        ]);
        const lines = [
          ...plans.map((p) => `Plan: ${p.text}`),
          ...events.map((e) => e.description),
          ...progress.map((p) => p.text),
          ...feelings.map((f) => {
            const name = names.get(f.feelingTypeId)?.name ?? 'Feeling';
            return f.note ? `${name}: ${f.note}` : name;
          }),
        ];
        return lines.length > 0 ? { months, date: then, lines: lines.slice(0, LINES) } : null;
      }),
    );
    return found.filter((x) => x !== null);
  }

  async worries(ctx: RequestContext): Promise<WorriesResponse> {
    const today = todayIn(ctx.timezone, this.clock);
    const [names, feelings] = await Promise.all([
      this.typeNames(ctx),
      this.feelings.list(ctx.userId, this.span(ctx, addDays(today, -364), addDays(today, -90))),
    ]);
    return feelings.flatMap((f) => {
      const type = names.get(f.feelingTypeId);
      return f.note && !f.outcome && type && type.tone < 0
        ? [{ id: f.id, at: f.at.toISOString(), name: type.name, note: f.note }]
        : [];
    });
  }

  private async typeNames(ctx: RequestContext) {
    return new Map((await this.types.list(ctx.userId)).map((t) => [t.id, t]));
  }

  /** The instants covering the local dates `from`..`to`. */
  private span(ctx: RequestContext, from: DateString, to: DateString) {
    return {
      from: startOfDayInZone(from, ctx.timezone),
      to: startOfDayInZone(addDays(to, 1), ctx.timezone),
    };
  }
}
