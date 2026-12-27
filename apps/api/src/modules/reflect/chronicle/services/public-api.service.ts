import type { CreateEntryRequest } from '@lesfric/contracts';
import type { EntryService } from './entry.service.js';
import type { Tx } from '../../../../shared/db/unit-of-work.js';
import { ValidationError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import type { CommitApi } from '../../commit/index.js';
import type { ChronicleApi, EntryInfo } from '../chronicle.api.js';
import { checkTimes } from '../domain/rules.js';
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
  ) {}

  async importEntry(ctx: RequestContext, input: CreateEntryRequest, externalId: string) {
    return (await this.entryService.create(ctx, input, externalId)).id;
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
        taskId: null,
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
    return all.map(({ id, name, color, autoJournal }) => ({ id, name, color, autoJournal }));
  }

  detachPerson(userId: string, personId: string, tx: Tx): Promise<void> {
    return this.entries.detachPerson(userId, personId, tx);
  }

  private async describe(ctx: RequestContext, entries: TimeEntry[], tx?: Tx): Promise<EntryInfo[]> {
    const tasks = await this.commit.describeTasks(
      ctx,
      entries.flatMap((e) => e.taskId ?? []),
      tx,
    );
    return entries.map((e) => {
      const task = e.taskId ? tasks.get(e.taskId) : undefined;
      return {
        id: e.id,
        label: e.title ?? task?.name ?? 'Untitled',
        description: e.description,
        start: e.start,
        end: e.end,
        personIds: e.personIds,
        medium: e.medium,
        initiatedBy: e.initiatedBy,
        topic: e.topic,
        reason: e.reason,
        categoryId: task?.goalId || task?.categoryId ? task.categoryId : e.categoryId,
        focus: e.focus,
        taskId: e.taskId,
      };
    });
  }
}
