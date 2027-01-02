import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { toDateStringInZone } from '../../../../shared/time/dates.js';
import { isWithPeople, type ChronicleApi } from '../../chronicle/index.js';
import type { Meeting } from '../domain/stats.js';
import type { InteractionRepository } from '../repositories/connect.repository.js';

/** Puts standalone interactions and time entries with people into one shape, for counting. */
export class MeetingSource {
  constructor(
    private readonly interactions: InteractionRepository,
    private readonly chronicle: ChronicleApi,
    private readonly clock: Clock,
  ) {}

  /** Every meeting, or only one person's, or only those since a moment. */
  async all(
    ctx: RequestContext,
    { personId, since }: { personId?: string; since?: Date } = {},
  ): Promise<Meeting[]> {
    const [standalone, entries] = await Promise.all([
      this.interactions.list(ctx.userId, {
        ...(personId && { personId }),
        ...(since && {
          range: {
            from: since,
            // Nothing is logged ahead of time, so these only need to be past any date.
            to: new Date('9999-01-01'),
            fromDate: toDateStringInZone(since, ctx.timezone),
            toDate: '9999-12-31',
          },
        }),
      }),
      this.chronicle.listEntries(ctx, {
        withPerson: personId ?? true,
        ...(since && { from: since }),
      }),
    ]);
    const linkedIds = [...new Set(standalone.flatMap((i) => i.timeEntryId ?? []))];
    const linked = new Map(
      (await this.chronicle.findEntries(ctx, linkedIds)).map((e) => [e.id, e]),
    );
    const now = this.clock.now();
    // An interaction logged on its own has no category to choose, so it counts as talking.
    const talking = (await this.chronicle.categories(ctx)).find(isWithPeople)?.id ?? null;
    return [
      ...entries.map((e) => ({
        personIds: e.personIds,
        day: toDateStringInZone(e.start, ctx.timezone),
        span: { start: e.start, end: e.end ?? now },
        categoryId: e.categoryId,
      })),
      ...standalone.map((i) => ({
        personIds: i.personIds,
        day: i.start ? toDateStringInZone(i.start, ctx.timezone) : (i.date ?? ''),
        span: i.start && i.end ? { start: i.start, end: i.end } : null,
        categoryId: (i.timeEntryId && linked.get(i.timeEntryId)?.categoryId) || talking,
      })),
    ];
  }
}
