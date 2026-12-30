import type { CreateEntryRequest } from '@lesfric/contracts';
import type { EntryService } from './entry.service.js';
import type { OverlapService } from './overlap.service.js';
import type { Tx } from '../../../../shared/db/unit-of-work.js';
import { ValidationError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import type { CommitApi } from '../../commit/index.js';
import type { ChronicleApi, EntryInfo } from '../chronicle.api.js';
import { checkTimes } from '../domain/rules.js';
import { shareCategory, taskWeights } from '../domain/shares.js';
import type { TimeEntry } from '../domain/types.js';
import type { CategoryRepository } from '../repositories/category.repository.js';
import type { EntryRepository } from '../repositories/entry.repository.js';

export class ChroniclePublicApi implements ChronicleApi {
  constructor(
    private readonly entries: EntryRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly commit: CommitApi,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly entryService: EntryService,
    private readonly overlaps: OverlapService,
  ) {}

  async importEntry(ctx: RequestContext, input: CreateEntryRequest, externalId: string) {
    return (await this.entryService.create(ctx, input, externalId)).id;
  }

  async takeOver(ctx: RequestContext, entryId: string) {
    await this.overlaps.resolve(ctx, entryId);
  }

  async setFocus(ctx: RequestContext, entryId: string, focus: number) {
    await this.entryService.patch(ctx, entryId, { focus });
  }

  async listEntries(
    ctx: RequestContext,
    filter: { from?: Date; to?: Date; withPerson?: string | true },
  ): Promise<EntryInfo[]> {
    return this.describe(ctx, await this.entries.listAccepted(ctx.userId, filter));
  }

  async findEntries(ctx: RequestContext, ids: string[], tx?: Tx): Promise<EntryInfo[]> {
    if (ids.length === 0) return [];
    return this.describe(ctx, await this.entries.findByIds(ctx.userId, ids, tx), tx);
  }

  async logEntry(
    ctx: RequestContext,
    input: { title: string; start: Date; end: Date },
    tx: Tx,
  ): Promise<string> {
    const problem = checkTimes(input.start, input.end, this.clock.now());
    if (problem) {
      throw new ValidationError(
        problem === 'END_IN_FUTURE'
          ? "A time entry can't end in the future"
          : "A time entry can't be longer than 24 hours",
        { reason: problem },
      );
    }
    const entry = await this.entries.create(
      {
        id: this.ids.next(),
        userId: ctx.userId,
        ...input,
        description: null,
        focus: null,
        taskIds: [],
        taskShares: null,
        categoryId: null,
        personIds: [],
        medium: null,
        initiatedBy: [],
        topic: null,
        reason: null,
        source: 'manual',
        externalId: null,
        reviewState: 'accepted',
      },
      tx,
    );
    return entry.id;
  }

  async categories(ctx: RequestContext) {
    const all = await this.categoryRepo.list(ctx.userId);
    return all.map(({ id, name, color, autoJournal, leisure }) => ({
      id,
      name,
      color,
      autoJournal,
      leisure,
    }));
  }

  detachPerson(userId: string, personId: string, tx: Tx): Promise<void> {
    return this.entries.detachPerson(userId, personId, tx);
  }

  private async describe(ctx: RequestContext, entries: TimeEntry[], tx?: Tx): Promise<EntryInfo[]> {
    const tasks = await this.commit.describeTasks(
      ctx,
      entries.flatMap((e) => e.taskIds),
      tx,
    );
    return entries.map((e) => {
      const linked = e.taskIds.flatMap((id) => tasks.get(id) ?? []);
      const shares = linked.length > 0 ? linked : [undefined];
      const categories = shares.map((task) => shareCategory(task, e.categoryId));
      return {
        id: e.id,
        label: e.title ?? (linked.map((t) => t.name).join(', ') || 'Untitled'),
        description: e.description,
        start: e.start,
        end: e.end,
        personIds: e.personIds,
        medium: e.medium,
        initiatedBy: e.initiatedBy,
        topic: e.topic,
        reason: e.reason,
        categoryId: categories[0] ?? null,
        categoryIds: [...new Set(categories.flatMap((c) => c ?? []))],
        focus: e.focus,
        taskIds: e.taskIds,
        taskWeights: taskWeights(e),
      };
    });
  }
}
