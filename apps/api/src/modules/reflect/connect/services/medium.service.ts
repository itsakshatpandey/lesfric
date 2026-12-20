import { BuiltInMediumSchema, type MediumResponse } from '@lesfric/contracts';
import { ConflictError, NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { MediumRepository } from '../repositories/connect.repository.js';

/** 'in_person' and "In person" are the same name. */
const plain = (name: string) => name.toLowerCase().replaceAll('_', ' ').replace(/\s+/g, ' ');

const builtIn = new Set(BuiltInMediumSchema.options.map(plain));

/** The ways of interacting that a user adds on top of the built-in ones. */
export class MediumService {
  constructor(
    private readonly mediums: MediumRepository,
    private readonly ids: IdGenerator,
  ) {}

  async list(ctx: RequestContext): Promise<MediumResponse[]> {
    return (await this.mediums.list(ctx.userId)).map(({ id, name }) => ({ id, name }));
  }

  async create(ctx: RequestContext, name: string): Promise<MediumResponse> {
    await this.assertFree(ctx, name, null);
    const medium = await this.mediums.create({ id: this.ids.next(), userId: ctx.userId, name });
    return { id: medium.id, name: medium.name };
  }

  async rename(ctx: RequestContext, id: string, name: string): Promise<MediumResponse> {
    await this.assertFree(ctx, name, id);
    const medium = await this.mediums.rename(ctx.userId, id, name);
    if (!medium) throw new NotFoundError('Medium', id);
    return { id: medium.id, name: medium.name };
  }

  private async assertFree(ctx: RequestContext, name: string, self: string | null): Promise<void> {
    const taken =
      builtIn.has(plain(name)) ||
      (await this.mediums.list(ctx.userId)).some(
        (m) => m.id !== self && plain(m.name) === plain(name),
      );
    if (taken) throw new ConflictError('MEDIUM_EXISTS', 'You already have that one');
  }
}
