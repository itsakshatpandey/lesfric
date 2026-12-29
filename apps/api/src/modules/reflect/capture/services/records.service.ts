import type {
  CreateEventRequest,
  CreateProgressRequest,
  EventListQuery,
  JournalListQuery,
  PatchEventRequest,
  PatchProgressRequest,
  PlanListQuery,
  ProgressListQuery,
} from '@lesfric/contracts';
import type { UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import { NotFoundError, ValidationError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import {
  addDays,
  startOfDayInZone,
  todayIn,
  toDateStringInZone,
  type DateString,
} from '../../../../shared/time/dates.js';
import type { CaptureEvent, Journal, Plan, Progress } from '../domain/types.js';
import { entryIdsIn, renderJournal, withEntries } from '../domain/journal-render.js';
import type { CategoriesPort, EntriesPort, GoalsPort } from '../ports.js';
import type { FeelingRepository, ThoughtRepository } from '../repositories/capture.repository.js';
import type {
  DateRange,
  EventRepository,
  JournalRepository,
  PlanRepository,
  ProgressRepository,
} from '../repositories/records.repository.js';

const range = (q: { from?: string | undefined; to?: string | undefined }): DateRange | undefined =>
  q.from && q.to ? { from: q.from, to: q.to } : undefined;

/** Events, journal pages, plans and progress notes. */
export class RecordsService {
  constructor(
    private readonly events: EventRepository,
    private readonly journals: JournalRepository,
    private readonly plans: PlanRepository,
    private readonly progress: ProgressRepository,
    private readonly feelings: FeelingRepository,
    private readonly thoughts: ThoughtRepository,
    private readonly categories: CategoriesPort,
    private readonly goals: GoalsPort,
    private readonly entries: EntriesPort,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  listEvents(ctx: RequestContext, query: EventListQuery): Promise<CaptureEvent[]> {
    const days = range(query);
    return this.events.list(
      ctx.userId,
      days && {
        from: startOfDayInZone(days.from, ctx.timezone),
        to: startOfDayInZone(addDays(days.to, 1), ctx.timezone),
      },
      {
        ...(query.limit && { limit: query.limit }),
        ...(query.before && { before: { at: new Date(query.before), id: query.beforeId } }),
      },
    );
  }

  async getEvent(ctx: RequestContext, id: string): Promise<CaptureEvent> {
    const event = await this.events.findById(ctx.userId, id);
    if (!event) throw new NotFoundError('Event', id);
    return event;
  }

  createEvent(ctx: RequestContext, input: CreateEventRequest): Promise<CaptureEvent> {
    return this.events.create({
      id: this.ids.next(),
      userId: ctx.userId,
      description: input.description,
      at: input.at ? this.past(input.at) : this.clock.now(),
    });
  }

  async patchEvent(
    ctx: RequestContext,
    id: string,
    input: PatchEventRequest,
  ): Promise<CaptureEvent> {
    const updated = await this.events.update(ctx.userId, id, {
      ...(input.description !== undefined && { description: input.description }),
      ...(input.at !== undefined && { at: this.past(input.at) }),
    });
    if (!updated) throw new NotFoundError('Event', id);
    return updated;
  }

  /** The thoughts and feelings about the event stay, without the link. */
  async deleteEvent(ctx: RequestContext, id: string): Promise<void> {
    await this.uow.run(async (tx) => {
      if (!(await this.events.delete(ctx.userId, id, tx))) throw new NotFoundError('Event', id);
      // One after another: operations in a transaction share a session.
      await this.feelings.detachEvent(ctx.userId, id, tx);
      await this.thoughts.detachEvent(ctx.userId, id, tx);
    });
  }

  /**
   * The stored pages, each with every time entry of its day in an automatically journaled
   * category, and a page for each such day that nothing has been written for.
   */
  async listJournals(ctx: RequestContext, query: JournalListQuery): Promise<Journal[]> {
    const days = range(query);
    const stored = await this.journals.list(ctx.userId, {
      ...(query.categoryId && { categoryId: query.categoryId }),
      ...(days && { range: days }),
      ...(query.limit && { limit: query.limit }),
      ...(query.before && { before: query.before }),
    });
    const logged = await this.journaled(ctx, this.pageDays(ctx, query, stored) ?? days);
    const starts = new Map(logged.map((e) => [e.id, e.start]));
    const byDay = new Map<string, typeof logged>();
    for (const entry of logged) {
      if (query.categoryId && entry.categoryId !== query.categoryId) continue;
      const key = `${entry.date} ${entry.categoryId}`;
      byDay.set(key, [...(byDay.get(key) ?? []), entry]);
    }
    const pages = stored.map((page) => {
      const key = `${page.date} ${page.categoryId}`;
      const own = byDay.get(key) ?? [];
      byDay.delete(key);
      return { ...page, text: withEntries(page.text, own, starts, ctx.timezone) };
    });
    for (const own of byDay.values()) {
      const [first] = own;
      if (!first) continue;
      pages.push({
        id: this.ids.next(),
        userId: ctx.userId,
        categoryId: first.categoryId,
        date: first.date,
        text: withEntries('', own, starts, ctx.timezone),
        createdAt: first.start,
        updatedAt: first.start,
      });
    }
    return pages.sort((a, b) => b.date.localeCompare(a.date));
  }

  /**
   * The days a page of journals covers, for finding its time entries: down to the oldest
   * stored page, or all the way once there are no more stored ones.
   */
  private pageDays(
    ctx: RequestContext,
    { limit, before }: JournalListQuery,
    stored: Journal[],
  ): DateRange | undefined {
    if (!limit) return undefined;
    const oldest = stored.length === limit ? stored.at(-1)?.date : undefined;
    return {
      from: oldest ?? '1970-01-01',
      to: before ? addDays(before, -1) : todayIn(ctx.timezone, this.clock),
    };
  }

  /** Automatically journaled entries that started on the days asked for, each with its day. */
  private async journaled(ctx: RequestContext, days: DateRange | undefined) {
    const found = await this.entries.journaled(
      ctx,
      days
        ? {
            from: startOfDayInZone(days.from, ctx.timezone),
            to: startOfDayInZone(addDays(days.to, 1), ctx.timezone),
          }
        : {},
    );
    return found
      .map((e) => ({ ...e, date: toDateStringInZone(e.start, ctx.timezone) }))
      .filter((e) => !days || (e.date >= days.from && e.date <= days.to));
  }

  /** Each page as it reads, with its time entries filled in. */
  async readJournals(ctx: RequestContext, pages: Journal[]): Promise<string[]> {
    const ids = [...new Set(pages.flatMap((p) => entryIdsIn(p.text)))];
    const found = ids.length > 0 ? await this.entries.find(ctx, ids) : [];
    const byId = new Map(found.map((e) => [e.id, e]));
    return pages.map((p) => renderJournal(p.text, byId, ctx.timezone));
  }

  async putJournal(
    ctx: RequestContext,
    categoryId: string,
    date: DateString,
    text: string,
  ): Promise<Journal> {
    this.notFuture(ctx, date);
    await this.categories.assertExists(ctx, categoryId);
    return this.journals.put({ id: this.ids.next(), userId: ctx.userId, categoryId, date, text });
  }

  async deleteJournal(ctx: RequestContext, categoryId: string, date: DateString): Promise<void> {
    if (await this.journals.delete(ctx.userId, categoryId, date)) return;
    // A page made of nothing but time entries isn't stored, so there is nothing to remove.
    const logged = await this.journaled(ctx, { from: date, to: date });
    if (!logged.some((e) => e.categoryId === categoryId)) throw new NotFoundError('Journal page');
  }

  listPlans(ctx: RequestContext, query: PlanListQuery): Promise<Plan[]> {
    return this.plans.list(ctx.userId, range(query), {
      ...(query.limit && { limit: query.limit }),
      ...(query.before && { before: query.before }),
    });
  }

  putPlan(ctx: RequestContext, date: DateString, text: string): Promise<Plan> {
    return this.plans.put({ id: this.ids.next(), userId: ctx.userId, date, text });
  }

  async deletePlan(ctx: RequestContext, date: DateString): Promise<void> {
    if (!(await this.plans.delete(ctx.userId, date))) throw new NotFoundError('Plan');
  }

  listProgress(ctx: RequestContext, query: ProgressListQuery): Promise<Progress[]> {
    const days = range(query);
    return this.progress.list(ctx.userId, {
      ...(query.goalId && { goalId: query.goalId }),
      ...(days && { range: days }),
    });
  }

  async createProgress(ctx: RequestContext, input: CreateProgressRequest): Promise<Progress> {
    const date = input.date ?? todayIn(ctx.timezone, this.clock);
    this.notFuture(ctx, date);
    const goalIds = input.goalIds ?? [];
    await this.assertGoals(ctx, goalIds);
    return this.progress.create({
      id: this.ids.next(),
      userId: ctx.userId,
      date,
      text: input.text,
      goalIds,
    });
  }

  async patchProgress(
    ctx: RequestContext,
    id: string,
    input: PatchProgressRequest,
  ): Promise<Progress> {
    if (input.date) this.notFuture(ctx, input.date);
    if (input.goalIds) await this.assertGoals(ctx, input.goalIds);
    const updated = await this.progress.update(ctx.userId, id, {
      ...(input.date !== undefined && { date: input.date }),
      ...(input.text !== undefined && { text: input.text }),
      ...(input.goalIds !== undefined && { goalIds: input.goalIds }),
    });
    if (!updated) throw new NotFoundError('Progress note', id);
    return updated;
  }

  async deleteProgress(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.progress.delete(ctx.userId, id))) throw new NotFoundError('Progress note', id);
  }

  private async assertGoals(ctx: RequestContext, goalIds: string[]): Promise<void> {
    if (goalIds.length > 0) await this.goals.assertExist(ctx.userId, goalIds);
  }

  private notFuture(ctx: RequestContext, date: DateString): void {
    if (date > todayIn(ctx.timezone, this.clock)) {
      throw new ValidationError('That day hasn’t happened yet', { reason: 'DATE_IN_FUTURE' });
    }
  }

  private past(iso: string): Date {
    const at = new Date(iso);
    // A minute of slack for a client clock that runs a little fast.
    if (at.getTime() > this.clock.now().getTime() + 60_000) {
      throw new ValidationError('An event can’t be in the future', { reason: 'DATE_IN_FUTURE' });
    }
    return at;
  }
}
