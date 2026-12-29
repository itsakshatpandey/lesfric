import type {
  CaptureListQuery,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateThoughtRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchThoughtRequest,
} from '@lesfric/contracts';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { addDays, startOfDayInZone } from '../../../../shared/time/dates.js';
import type { EventRepository } from '../repositories/records.repository.js';
import type { Feeling, FeelingType, Thought } from '../domain/types.js';
import type { InteractionsPort, PeoplePort } from '../ports.js';
import type {
  FeelingRepository,
  FeelingTypeRepository,
  ThoughtRepository,
} from '../repositories/capture.repository.js';

export class CaptureService {
  constructor(
    private readonly types: FeelingTypeRepository,
    private readonly feelings: FeelingRepository,
    private readonly thoughts: ThoughtRepository,
    private readonly events: EventRepository,
    private readonly people: PeoplePort,
    private readonly interactions: InteractionsPort,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  listTypes(ctx: RequestContext): Promise<FeelingType[]> {
    return this.types.list(ctx.userId);
  }

  createType(ctx: RequestContext, input: CreateFeelingTypeRequest): Promise<FeelingType> {
    return this.types.create({ id: this.ids.next(), userId: ctx.userId, ...input });
  }

  async patchType(
    ctx: RequestContext,
    id: string,
    input: PatchFeelingTypeRequest,
  ): Promise<FeelingType> {
    const updated = await this.types.update(ctx.userId, id, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.tone !== undefined && { tone: input.tone }),
    });
    if (!updated) throw new NotFoundError('Feeling', id);
    return updated;
  }

  async deleteType(ctx: RequestContext, id: string): Promise<void> {
    if (await this.feelings.existsOfType(ctx.userId, id)) {
      throw new ConflictError(
        'FEELING_IN_USE',
        'You have logged this feeling before. Rename it instead, or delete those logs first.',
      );
    }
    if (!(await this.types.delete(ctx.userId, id))) throw new NotFoundError('Feeling', id);
  }

  listFeelings(ctx: RequestContext, query: CaptureListQuery): Promise<Feeling[]> {
    return this.feelings.list(ctx.userId, this.filterOf(ctx, query));
  }

  async createFeeling(ctx: RequestContext, input: CreateFeelingRequest): Promise<Feeling> {
    await this.assertType(ctx, input.feelingTypeId);
    const personIds = input.personIds ?? [];
    await this.assertPeople(ctx, personIds);
    const eventIds = input.eventIds ?? [];
    await this.assertEvents(ctx, eventIds);
    const interactionIds = input.interactionIds ?? [];
    await this.assertInteractions(ctx, interactionIds);
    return this.feelings.create({
      id: this.ids.next(),
      userId: ctx.userId,
      feelingTypeId: input.feelingTypeId,
      note: input.note ?? null,
      outcome: input.outcome ?? null,
      at: input.at ? this.past(input.at) : this.clock.now(),
      personIds,
      eventIds,
      interactionIds,
      moment: input.moment ?? 'day',
      untimed: false,
    });
  }

  async patchFeeling(
    ctx: RequestContext,
    id: string,
    input: PatchFeelingRequest,
  ): Promise<Feeling> {
    if (input.feelingTypeId) await this.assertType(ctx, input.feelingTypeId);
    if (input.personIds) await this.assertPeople(ctx, input.personIds);
    if (input.eventIds) await this.assertEvents(ctx, input.eventIds);
    if (input.interactionIds) {
      // Only what is being added: an interaction deleted since must not block the edit.
      const current = await this.feelings.findById(ctx.userId, id);
      if (!current) throw new NotFoundError('Feeling', id);
      const had = new Set(current.interactionIds);
      await this.assertInteractions(
        ctx,
        input.interactionIds.filter((i) => !had.has(i)),
      );
    }
    const updated = await this.feelings.update(ctx.userId, id, {
      ...(input.interactionIds !== undefined && { interactionIds: input.interactionIds }),
      ...(input.moment !== undefined && { moment: input.moment }),
      ...(input.eventIds !== undefined && { eventIds: input.eventIds }),
      ...(input.feelingTypeId !== undefined && { feelingTypeId: input.feelingTypeId }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.outcome !== undefined && { outcome: input.outcome }),
      ...(input.at !== undefined && { at: this.past(input.at), untimed: false }),
      ...(input.personIds !== undefined && { personIds: input.personIds }),
    });
    if (!updated) throw new NotFoundError('Feeling', id);
    return updated;
  }

  async deleteFeeling(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.feelings.delete(ctx.userId, id))) throw new NotFoundError('Feeling', id);
  }

  listThoughts(ctx: RequestContext, query: CaptureListQuery): Promise<Thought[]> {
    return this.thoughts.list(ctx.userId, this.filterOf(ctx, query));
  }

  async createThought(ctx: RequestContext, input: CreateThoughtRequest): Promise<Thought> {
    const personIds = input.personIds ?? [];
    await this.assertPeople(ctx, personIds);
    const eventIds = input.eventIds ?? [];
    await this.assertEvents(ctx, eventIds);
    const interactionIds = input.interactionIds ?? [];
    await this.assertInteractions(ctx, interactionIds);
    return this.thoughts.create({
      id: this.ids.next(),
      userId: ctx.userId,
      text: input.text,
      at: input.at ? this.past(input.at) : this.clock.now(),
      personIds,
      eventIds,
      interactionIds,
      moment: input.moment ?? 'day',
      actionable: input.actionable ?? false,
      doneAt: input.done ? this.clock.now() : null,
      taskId: input.taskId ?? null,
    });
  }

  async patchThought(
    ctx: RequestContext,
    id: string,
    input: PatchThoughtRequest,
  ): Promise<Thought> {
    if (input.personIds) await this.assertPeople(ctx, input.personIds);
    if (input.eventIds) await this.assertEvents(ctx, input.eventIds);
    if (input.interactionIds) {
      // Only what is being added: an interaction deleted since must not block the edit.
      const current = await this.thoughts.findById(ctx.userId, id);
      if (!current) throw new NotFoundError('Thought', id);
      const had = new Set(current.interactionIds);
      await this.assertInteractions(
        ctx,
        input.interactionIds.filter((i) => !had.has(i)),
      );
    }
    const updated = await this.thoughts.update(ctx.userId, id, {
      ...(input.interactionIds !== undefined && { interactionIds: input.interactionIds }),
      ...(input.moment !== undefined && { moment: input.moment }),
      ...(input.eventIds !== undefined && { eventIds: input.eventIds }),
      ...(input.text !== undefined && { text: input.text }),
      ...(input.actionable !== undefined && { actionable: input.actionable }),
      ...(input.done !== undefined && { doneAt: input.done ? this.clock.now() : null }),
      ...(input.taskId !== undefined && { taskId: input.taskId }),
      ...(input.at !== undefined && { at: this.past(input.at) }),
      ...(input.personIds !== undefined && { personIds: input.personIds }),
    });
    if (!updated) throw new NotFoundError('Thought', id);
    return updated;
  }

  async deleteThought(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.thoughts.delete(ctx.userId, id))) throw new NotFoundError('Thought', id);
  }

  private async assertType(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.types.findById(ctx.userId, id))) throw new NotFoundError('Feeling', id);
  }

  private filterOf(ctx: RequestContext, query: CaptureListQuery) {
    return {
      ...(query.personId && { personId: query.personId }),
      ...(query.eventId && { eventId: query.eventId }),
      ...(query.linked && { linked: true }),
      ...(query.actionable && { actionable: true }),
      ...(query.from &&
        query.to && {
          from: startOfDayInZone(query.from, ctx.timezone),
          to: startOfDayInZone(addDays(query.to, 1), ctx.timezone),
        }),
    };
  }

  private past(iso: string): Date {
    const at = new Date(iso);
    // A minute of slack for a client clock that runs a little fast.
    if (at.getTime() > this.clock.now().getTime() + 60_000) {
      throw new ValidationError('That hasn’t happened yet', { reason: 'DATE_IN_FUTURE' });
    }
    return at;
  }

  private async assertEvents(ctx: RequestContext, eventIds: string[]): Promise<void> {
    if (eventIds.length === 0) return;
    if ((await this.events.countByIds(ctx.userId, eventIds)) !== eventIds.length) {
      throw new NotFoundError('Event');
    }
  }

  private async assertInteractions(ctx: RequestContext, ids: string[]): Promise<void> {
    if (ids.length > 0) await this.interactions.assertExist(ctx, ids);
  }

  private async assertPeople(ctx: RequestContext, personIds: string[]): Promise<void> {
    if (personIds.length > 0) await this.people.assertExist(ctx.userId, personIds);
  }
}
