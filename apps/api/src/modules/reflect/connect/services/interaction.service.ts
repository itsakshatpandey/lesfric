import type {
  CreateInteractionRequest,
  InteractionListQuery,
  InteractionResponse,
  PatchInteractionRequest,
} from '@lesfric/contracts';
import type { Tx, UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import { NotFoundError, ValidationError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import { initiatorsAfter } from '../../../../shared/initiators.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { addDays, startOfDayInZone, todayIn } from '../../../../shared/time/dates.js';
import type { ChronicleApi, EntryInfo } from '../../chronicle/index.js';
import type { Interaction } from '../domain/types.js';
import type {
  InteractionRepository,
  PersonRepository,
} from '../repositories/connect.repository.js';

type When = Pick<Interaction, 'date' | 'start' | 'end'>;

const MAX_MS = 24 * 3600_000;

const invalid = (message: string, reason: string) => new ValidationError(message, { reason });

const iso = (d: Date | null) => d?.toISOString() ?? null;

function fromInteraction(i: Interaction, entry: EntryInfo | undefined): InteractionResponse {
  return {
    kind: 'interaction',
    id: i.id,
    personIds: i.personIds,
    date: i.date,
    start: iso(i.start),
    end: iso(i.end),
    summary: i.summary,
    medium: i.medium,
    initiatedBy: i.initiatedBy,
    topic: i.topic,
    reason: i.reason,
    timeEntry: entry ? { id: entry.id, label: entry.label } : null,
  };
}

function fromEntry(e: EntryInfo): InteractionResponse {
  return {
    kind: 'entry',
    id: e.id,
    personIds: e.personIds,
    date: null,
    start: iso(e.start),
    end: iso(e.end),
    summary: e.description,
    medium: e.medium,
    initiatedBy: e.initiatedBy,
    topic: e.topic,
    reason: e.reason,
    timeEntry: { id: e.id, label: e.label },
  };
}

export class InteractionService {
  constructor(
    private readonly interactions: InteractionRepository,
    private readonly people: PersonRepository,
    private readonly mediums: {
      assertExists(userId: string, medium: string | null | undefined, tx?: Tx): Promise<void>;
    },
    private readonly chronicle: ChronicleApi,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** Standalone interactions and time entries with people, as one list, newest first. */
  async feed(ctx: RequestContext, query: InteractionListQuery): Promise<InteractionResponse[]> {
    const range =
      query.from && query.to
        ? {
            from: startOfDayInZone(query.from, ctx.timezone),
            to: startOfDayInZone(addDays(query.to, 1), ctx.timezone),
            fromDate: query.from,
            toDate: query.to,
          }
        : undefined;
    const person = query.personId;
    const [standalone, entries] = await Promise.all([
      this.interactions.list(ctx.userId, {
        ...(person && { personId: person }),
        ...(range && { range }),
      }),
      this.chronicle.listEntries(ctx, {
        withPerson: person ?? true,
        ...(range && { from: range.from, to: range.to }),
      }),
    ]);
    const linked = await this.linkedEntries(ctx, standalone);
    const at = (r: InteractionResponse) =>
      r.start ? Date.parse(r.start) : startOfDayInZone(r.date ?? '', ctx.timezone).getTime();
    return [
      ...standalone.map((i) =>
        fromInteraction(i, i.timeEntryId ? linked.get(i.timeEntryId) : undefined),
      ),
      ...entries.map(fromEntry),
    ].sort((a, b) => at(b) - at(a));
  }

  async create(ctx: RequestContext, input: CreateInteractionRequest): Promise<InteractionResponse> {
    const when = this.when(ctx, input, null);
    const interaction = await this.uow.run(async (tx) => {
      await this.assertPeople(ctx, input.personIds, tx);
      await this.mediums.assertExists(ctx.userId, input.medium, tx);
      const timeEntryId = await this.link(ctx, input, when, null, tx);
      const initiatedBy = initiatorsAfter(input.initiatedBy, [], input.personIds);
      return this.interactions.create(
        {
          id: this.ids.next(),
          userId: ctx.userId,
          personIds: input.personIds,
          ...when,
          summary: input.summary ?? null,
          medium: input.medium ?? null,
          initiatedBy,
          topic: input.topic ?? null,
          reason: input.reason ?? null,
          timeEntryId,
          source: 'manual',
          externalId: null,
        },
        tx,
      );
    });
    return this.view(ctx, interaction);
  }

  async patch(
    ctx: RequestContext,
    id: string,
    input: PatchInteractionRequest,
  ): Promise<InteractionResponse> {
    const interaction = await this.uow.run(async (tx) => {
      const current = await this.interactions.findById(ctx.userId, id, tx);
      if (!current) throw new NotFoundError('Interaction', id);
      const when = this.when(ctx, input, current);
      if (input.personIds) await this.assertPeople(ctx, input.personIds, tx);
      await this.mediums.assertExists(ctx.userId, input.medium, tx);
      const timeEntryId = await this.link(ctx, input, when, current, tx);
      const updated = await this.interactions.update(
        ctx.userId,
        id,
        {
          ...when,
          timeEntryId,
          ...(input.personIds !== undefined && { personIds: input.personIds }),
          ...(input.summary !== undefined && { summary: input.summary }),
          ...(input.medium !== undefined && { medium: input.medium }),
          initiatedBy: initiatorsAfter(
            input.initiatedBy,
            current.initiatedBy,
            input.personIds ?? current.personIds,
          ),
          ...(input.topic !== undefined && { topic: input.topic }),
          ...(input.reason !== undefined && { reason: input.reason }),
        },
        tx,
      );
      if (!updated) throw new NotFoundError('Interaction', id);
      return updated;
    });
    return this.view(ctx, interaction);
  }

  async delete(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.interactions.delete(ctx.userId, id))) {
      throw new NotFoundError('Interaction', id);
    }
  }

  /** When the interaction is after `input` is applied: either a day, or a start and an end. */
  private when(
    ctx: RequestContext,
    input: PatchInteractionRequest,
    current: Interaction | null,
  ): When {
    const pick = (value: string | null | undefined, old: Date | null) =>
      value === undefined ? old : value === null ? null : new Date(value);
    const date = input.date !== undefined ? input.date : (current?.date ?? null);
    const start = pick(input.start, current?.start ?? null);
    const end = pick(input.end, current?.end ?? null);
    const today = todayIn(ctx.timezone, this.clock);
    if (date) {
      if (start || end) throw invalid('Give either a day or a start and end', 'DATE_AND_TIMES');
      if (date > today) throw invalid("An interaction can't be in the future", 'DATE_IN_FUTURE');
      return { date, start: null, end: null };
    }
    if (!start || !end) throw invalid('Give a day, or both a start and an end', 'WHEN_REQUIRED');
    if (end <= start) throw invalid('The end has to be after the start', 'END_BEFORE_START');
    if (end.getTime() > this.clock.now().getTime() + 60_000) {
      throw invalid("An interaction can't end in the future", 'END_IN_FUTURE');
    }
    if (end.getTime() - start.getTime() > MAX_MS) {
      throw invalid("An interaction can't be longer than 24 hours", 'TOO_LONG');
    }
    return { date: null, start, end };
  }

  /** The time entry the interaction will be linked to after `input` is applied. */
  private async link(
    ctx: RequestContext,
    input: PatchInteractionRequest,
    when: When,
    current: Interaction | null,
    tx: Tx,
  ): Promise<string | null> {
    if (input.newTimeEntry) {
      if (input.timeEntryId) {
        throw invalid('Send either timeEntryId or newTimeEntry, not both', 'TWO_LINKS');
      }
      if (!when.start || !when.end) {
        throw invalid('A time entry needs a start and an end', 'TIMES_REQUIRED');
      }
      return this.chronicle.logEntry(
        ctx,
        { title: input.newTimeEntry.title, start: when.start, end: when.end },
        tx,
      );
    }
    if (input.timeEntryId === undefined) return current?.timeEntryId ?? null;
    if (input.timeEntryId === null || input.timeEntryId === current?.timeEntryId) {
      return input.timeEntryId;
    }
    const [entry] = await this.chronicle.findEntries(ctx, [input.timeEntryId], tx);
    if (!entry) throw new NotFoundError('Time entry', input.timeEntryId);
    return entry.id;
  }

  private async assertPeople(ctx: RequestContext, ids: string[], tx: Tx): Promise<void> {
    if ((await this.people.countByIds(ctx.userId, ids, tx)) !== ids.length) {
      throw new NotFoundError('Person');
    }
  }

  private async linkedEntries(ctx: RequestContext, interactions: Interaction[]) {
    const ids = [...new Set(interactions.flatMap((i) => i.timeEntryId ?? []))];
    return new Map((await this.chronicle.findEntries(ctx, ids)).map((e) => [e.id, e]));
  }

  private async view(ctx: RequestContext, interaction: Interaction): Promise<InteractionResponse> {
    const linked = await this.linkedEntries(ctx, [interaction]);
    return fromInteraction(
      interaction,
      interaction.timeEntryId ? linked.get(interaction.timeEntryId) : undefined,
    );
  }
}
