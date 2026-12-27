import type { CreateCategoryRequest, PatchCategoryRequest } from '@lesfric/contracts';
import type { UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import { NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import type { CommitApi } from '../../commit/index.js';
import type { Category } from '../domain/types.js';
import type { CategoryUsagePort } from '../ports.js';
import type { CategoryRepository } from '../repositories/category.repository.js';
import type { EntryRepository } from '../repositories/entry.repository.js';

export class CategoryService {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly entries: EntryRepository,
    private readonly commit: CommitApi,
    private readonly usage: CategoryUsagePort,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  list(ctx: RequestContext): Promise<Category[]> {
    return this.categories.list(ctx.userId);
  }

  create(ctx: RequestContext, input: CreateCategoryRequest): Promise<Category> {
    return this.categories.create({
      id: this.ids.next(),
      userId: ctx.userId,
      name: input.name,
      color: input.color,
      autoJournal: input.autoJournal ?? false,
      leisure: input.leisure ?? false,
      archivedAt: null,
    });
  }

  async patch(ctx: RequestContext, id: string, input: PatchCategoryRequest): Promise<Category> {
    const updated = await this.categories.update(ctx.userId, id, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.autoJournal !== undefined && { autoJournal: input.autoJournal }),
      ...(input.leisure !== undefined && { leisure: input.leisure }),
      ...(input.archived !== undefined && { archivedAt: input.archived ? this.clock.now() : null }),
    });
    if (!updated) throw new NotFoundError('Category', id);
    return updated;
  }

  /** Goals and entries that had the category are left without one. */
  async delete(ctx: RequestContext, id: string): Promise<void> {
    await this.uow.run(async (tx) => {
      await this.usage.assertUnused(ctx.userId, id, tx);
      if (!(await this.categories.delete(ctx.userId, id, tx)))
        throw new NotFoundError('Category', id);
      await this.entries.clearCategory(ctx.userId, id, tx);
      await this.commit.clearCategory(ctx.userId, id, tx);
    });
  }
}
