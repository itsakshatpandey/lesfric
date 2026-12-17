import type {
  CaptureListQuery,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateThoughtRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchThoughtRequest,
} from '@lesfric/contracts';
import { ConflictError, NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import type { Feeling, FeelingType, Thought } from '../domain/types.js';
import type { PeoplePort } from '../ports.js';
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
    private readonly people: PeoplePort,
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
    return this.feelings.list(ctx.userId, query.personId ? { personId: query.personId } : {});
  }

  async createFeeling(ctx: RequestContext, input: CreateFeelingRequest): Promise<Feeling> {
    await this.assertType(ctx, input.feelingTypeId);
    const personIds = input.personIds ?? [];
    await this.assertPeople(ctx, personIds);
    return this.feelings.create({
      id: this.ids.next(),
      userId: ctx.userId,
      feelingTypeId: input.feelingTypeId,
      note: input.note ?? null,
      at: input.at ? new Date(input.at) : this.clock.now(),
      personIds,
    });
  }

  async patchFeeling(
    ctx: RequestContext,
    id: string,
    input: PatchFeelingRequest,
  ): Promise<Feeling> {
    if (input.feelingTypeId) await this.assertType(ctx, input.feelingTypeId);
    if (input.personIds) await this.assertPeople(ctx, input.personIds);
    const updated = await this.feelings.update(ctx.userId, id, {
      ...(input.feelingTypeId !== undefined && { feelingTypeId: input.feelingTypeId }),
      ...(input.note !== undefined && { note: input.note }),
      ...(input.at !== undefined && { at: new Date(input.at) }),
      ...(input.personIds !== undefined && { personIds: input.personIds }),
    });
    if (!updated) throw new NotFoundError('Feeling', id);
    return updated;
  }

  async deleteFeeling(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.feelings.delete(ctx.userId, id))) throw new NotFoundError('Feeling', id);
  }

  listThoughts(ctx: RequestContext, query: CaptureListQuery): Promise<Thought[]> {
    return this.thoughts.list(ctx.userId, query.personId ? { personId: query.personId } : {});
  }

  async createThought(ctx: RequestContext, input: CreateThoughtRequest): Promise<Thought> {
    const personIds = input.personIds ?? [];
    await this.assertPeople(ctx, personIds);
    return this.thoughts.create({
      id: this.ids.next(),
      userId: ctx.userId,
      text: input.text,
      at: input.at ? new Date(input.at) : this.clock.now(),
      personIds,
    });
  }

  async patchThought(
    ctx: RequestContext,
    id: string,
    input: PatchThoughtRequest,
  ): Promise<Thought> {
    if (input.personIds) await this.assertPeople(ctx, input.personIds);
    const updated = await this.thoughts.update(ctx.userId, id, {
      ...(input.text !== undefined && { text: input.text }),
      ...(input.at !== undefined && { at: new Date(input.at) }),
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

  private async assertPeople(ctx: RequestContext, personIds: string[]): Promise<void> {
    if (personIds.length > 0) await this.people.assertExist(ctx.userId, personIds);
  }
}
