import type {
  CreateEntryRequest,
  EntryListQuery,
  PatchEntryRequest,
  SplitEntryRequest,
  StartTimerRequest,
  StopTimerRequest,
} from '@lesfric/contracts';
import type { Tx, UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import { initiatorsAfter } from '../../../../shared/initiators.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { addDays, startOfDayInZone, toDateStringInZone } from '../../../../shared/time/dates.js';
import type { CommitApi, TaskInfo } from '../../commit/index.js';
import { checkTimes, MAX_ENTRY_MS, overlappingIds, type TimeProblem } from '../domain/rules.js';
import { shareCategory, taskWeights } from '../domain/shares.js';
import { snapshot } from '../domain/snapshot.js';
import { isWithPeople } from '../domain/with-people.js';
import type { TimeEntry } from '../domain/types.js';
import type { JournalPort, MediumPort, PeoplePort } from '../ports.js';
import type { CategoryRepository } from '../repositories/category.repository.js';
import type { EntryRepository } from '../repositories/entry.repository.js';

/** An entry plus what is computed for display. */
export type TaskShare = TaskInfo & { shareCategoryId: string | null; share: number };
export type EntryView = TimeEntry & {
  task: TaskShare | null;
  tasks: TaskShare[];
  overlaps: boolean;
};

const messages: Record<TimeProblem, string> = {
  END_BEFORE_START: 'The end has to be after the start',
  END_IN_FUTURE: "An entry can't end in the future",
  START_IN_FUTURE: "A timer can't start in the future",
  TOO_LONG: "An entry can't be longer than 24 hours",
};

function assertTimes(start: Date, end: Date | null, now: Date): void {
  const problem = checkTimes(start, end, now);
  if (problem) throw new ValidationError(messages[problem], { reason: problem });
}

function assertTitled(title: string | null, taskIds: string[]): void {
  if (!title && taskIds.length === 0) {
    throw new ValidationError('Give the entry a title or link it to a task', {
      reason: 'TITLE_REQUIRED',
    });
  }
}

type InteractionInput = {
  personIds?: string[] | undefined;
  medium?: TimeEntry['medium'] | undefined;
  initiatedBy?: string[] | undefined;
  topic?: string | null | undefined;
  reason?: string | null | undefined;
};

/** The interaction fields that `input` sets. */
function interactionPatch(input: InteractionInput) {
  return {
    ...(input.personIds !== undefined && { personIds: input.personIds }),
    ...(input.medium !== undefined && { medium: input.medium }),
    ...(input.topic !== undefined && { topic: input.topic }),
    ...(input.reason !== undefined && { reason: input.reason }),
  };
}

/** Who reached out, once `input` is applied to an entry. */
function initiators(input: InteractionInput, current: TimeEntry | null): string[] {
  return initiatorsAfter(
    input.initiatedBy,
    current?.initiatedBy ?? [],
    input.personIds ?? current?.personIds ?? [],
  );
}

const noInteraction = {
  personIds: [],
  medium: null,
  topic: null,
  reason: null,
};

type CompleteInput = {
  completeTask?: boolean | undefined;
  completeTaskIds?: string[] | undefined;
  completeNewTask?: boolean | undefined;
};

type Link = { taskIds: string[]; taskShares: number[] | null; categoryId: string | null };

/** The parts of the time once `input` is applied and the entry is on `taskIds`. */
function sharesAfter(input: LinkInput, current: TimeEntry | null, taskIds: string[]) {
  if (input.taskShares === undefined) {
    // Parts chosen for one set of tasks mean nothing for another.
    return current && current.taskIds.join() === taskIds.join() ? current.taskShares : null;
  }
  if (input.taskShares && input.taskShares.length !== taskIds.length) {
    throw new ValidationError('Give one multiplier for each task', { reason: 'SHARES' });
  }
  return input.taskShares;
}

/** Which of the linked tasks `input` marks as done. */
function completions(input: CompleteInput, link: Link & { newTaskId: string | null }): string[] {
  const asked = [...(input.completeTaskIds ?? [])];
  if (input.completeNewTask && link.newTaskId) asked.push(link.newTaskId);
  if (asked.some((id) => !link.taskIds.includes(id))) {
    throw new ValidationError('Only a linked task can be completed', { reason: 'NO_TASK' });
  }
  const done = input.completeTask ? link.taskIds : [...new Set(asked)];
  if (done.length === 0 && (input.completeTask || input.completeNewTask)) {
    throw new ValidationError('Link a task to complete it with this entry', { reason: 'NO_TASK' });
  }
  return done;
}

type LinkInput = {
  taskId?: string | null | undefined;
  taskIds?: string[] | undefined;
  taskShares?: number[] | null | undefined;
  categoryId?: string | null | undefined;
  newTask?: { name: string; goalId?: string | null | undefined } | undefined;
};

export class EntryService {
  constructor(
    private readonly entries: EntryRepository,
    private readonly categories: CategoryRepository,
    private readonly commit: CommitApi,
    private readonly people: PeoplePort,
    private readonly mediums: MediumPort,
    private readonly journal: JournalPort,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async list(ctx: RequestContext, { from, to }: EntryListQuery): Promise<EntryView[]> {
    const entries = await this.entries.listOverlapping(
      ctx.userId,
      startOfDayInZone(from, ctx.timezone),
      startOfDayInZone(addDays(to, 1), ctx.timezone),
    );
    return this.views(ctx, entries);
  }

  /** With `externalId`, the entry is an automatic one, and is made only once. */
  async create(
    ctx: RequestContext,
    input: CreateEntryRequest,
    externalId: string | null = null,
  ): Promise<EntryView> {
    const start = new Date(input.start);
    const end = new Date(input.end);
    assertTimes(start, end, this.clock.now());
    const source = externalId === null ? 'manual' : 'auto';
    const entry = await this.uow.run(async (tx) => {
      if (externalId !== null) {
        const known = await this.entries.findByExternal(ctx.userId, source, externalId, tx);
        if (known) return known;
      }
      await this.assertPeople(ctx, input, tx);
      const { newTaskId, ...resolved } = await this.resolveLink(ctx, input, null, tx);
      const link = await this.categorised(ctx, resolved, input.personIds, tx);
      const done = completions(input, { ...link, newTaskId });
      const title = input.title ?? null;
      assertTitled(title, link.taskIds);
      const created = await this.entries.create(
        {
          id: this.ids.next(),
          userId: ctx.userId,
          title,
          description: input.description ?? null,
          focus: input.focus ?? null,
          start,
          end,
          ...link,
          ...noInteraction,
          ...interactionPatch(input),
          initiatedBy: initiators(input, null),
          source,
          externalId,
          reviewState: 'accepted',
        },
        tx,
      );
      await this.afterFinish(ctx, created, end, done, tx);
      await this.writeToJournal(ctx, created, tx);
      return created;
    });
    return this.view(ctx, entry);
  }

  async patch(ctx: RequestContext, id: string, input: PatchEntryRequest): Promise<EntryView> {
    const entry = await this.uow.run(async (tx) => {
      const current = await this.load(ctx, id, tx);
      const start = input.start ? new Date(input.start) : current.start;
      const end = input.end ? new Date(input.end) : current.end;
      assertTimes(start, end, this.clock.now());
      await this.assertPeople(ctx, input, tx);
      const { newTaskId, ...resolved } = await this.resolveLink(ctx, input, current, tx);
      const people = input.personIds ?? current.personIds;
      const link = await this.categorised(ctx, resolved, people, tx);
      const done = completions(input, { ...link, newTaskId });
      const title = input.title !== undefined ? input.title : current.title;
      // A running timer may still be anonymous. It needs a name by the time it stops.
      if (end !== null) assertTitled(title, link.taskIds);
      const updated = await this.entries.update(
        ctx.userId,
        id,
        {
          start,
          end,
          title,
          ...link,
          ...interactionPatch(input),
          initiatedBy: initiators(input, current),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.focus !== undefined && { focus: input.focus }),
        },
        tx,
      );
      if (!updated) throw new NotFoundError('Time entry', id);
      const added = link.taskIds.filter((taskId) => !current.taskIds.includes(taskId));
      const workChanged =
        added.length > 0 ||
        link.taskIds.length !== current.taskIds.length ||
        end?.getTime() !== current.end?.getTime();
      if (end !== null) {
        if (workChanged || done.length > 0) await this.afterFinish(ctx, updated, end, done, tx);
        if (current.end === null) await this.writeToJournal(ctx, updated, tx);
      } else {
        if (done.length > 0) {
          throw new ValidationError('Stop the timer to complete its task', {
            reason: 'TIMER_RUNNING',
          });
        }
        for (const taskId of added) await this.commit.recordActivity(ctx, taskId, start, tx);
      }
      return updated;
    });
    return this.view(ctx, entry);
  }

  /**
   * Cuts one entry in two. Both halves keep everything about it; splitting a running timer
   * leaves the second half running.
   */
  async split(ctx: RequestContext, id: string, input: SplitEntryRequest): Promise<EntryView[]> {
    const at = new Date(input.at);
    const parts = await this.uow.run(async (tx) => {
      const current = await this.load(ctx, id, tx);
      const now = this.clock.now();
      if (at <= current.start || at >= (current.end ?? now)) {
        throw new ValidationError('Pick a time inside the entry', { reason: 'OUTSIDE_ENTRY' });
      }
      assertTimes(current.start, at, now);
      // The first half is finished first, so a running second half doesn't clash with it.
      const title = current.title ?? (current.taskIds.length > 0 ? null : 'Untitled');
      const first = await this.entries.update(ctx.userId, id, { end: at, title }, tx);
      if (!first) throw new NotFoundError('Time entry', id);
      const second = await this.entries.create(
        { ...snapshot(current), id: this.ids.next(), start: at, externalId: null },
        tx,
      );
      return [first, second];
    });
    return this.views(ctx, parts);
  }

  async delete(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.entries.delete(ctx.userId, id))) throw new NotFoundError('Time entry', id);
  }

  async timer(ctx: RequestContext): Promise<EntryView | null> {
    const running = await this.entries.findRunning(ctx.userId);
    return running ? this.view(ctx, running) : null;
  }

  async start(ctx: RequestContext, input: StartTimerRequest): Promise<EntryView> {
    const attempt = () =>
      this.uow.run(async (tx) => {
        const now = this.clock.now();
        const running = await this.entries.findRunning(ctx.userId, tx);
        if (running) await this.stopForReplacement(ctx, running, now, tx);
        await this.assertPeople(ctx, input, tx);
        const { newTaskId: _, ...resolved } = await this.resolveLink(ctx, input, null, tx);
        const link = await this.categorised(ctx, resolved, input.personIds, tx);
        const created = await this.entries.create(
          {
            id: this.ids.next(),
            userId: ctx.userId,
            title: input.title ?? null,
            description: input.description ?? null,
            focus: input.focus ?? null,
            start: now,
            end: null,
            ...link,
            ...noInteraction,
            ...interactionPatch(input),
            initiatedBy: initiators(input, null),
            source: 'timer',
            externalId: null,
            reviewState: 'accepted',
          },
          tx,
        );
        for (const taskId of link.taskIds) {
          await this.commit.recordActivity(ctx, taskId, now, tx);
        }
        return created;
      });
    let entry: TimeEntry;
    try {
      entry = await attempt();
    } catch (err) {
      // Another device started a timer at the same moment. Retrying stops that one.
      if (!(err instanceof ConflictError && reasonOf(err) === 'TIMER_RUNNING')) throw err;
      entry = await attempt();
    }
    return this.view(ctx, entry);
  }

  async stop(ctx: RequestContext, input: StopTimerRequest): Promise<EntryView> {
    const entry = await this.uow.run(async (tx) => {
      const running = await this.entries.findRunning(ctx.userId, tx);
      if (!running) throw new ConflictError('NO_TIMER', 'No timer is running');
      const now = this.clock.now();
      if (!input.at && now.getTime() - running.start.getTime() > MAX_ENTRY_MS) throw tooLong();
      const end = input.at ? new Date(input.at) : now;
      assertTimes(running.start, end, now);
      await this.assertPeople(ctx, input, tx);
      const { newTaskId, ...resolved } = await this.resolveLink(ctx, input, running, tx);
      const people = input.personIds ?? running.personIds;
      const link = await this.categorised(ctx, resolved, people, tx);
      const done = completions(input, { ...link, newTaskId });
      const title = input.title !== undefined ? input.title : running.title;
      assertTitled(title, link.taskIds);
      const updated = await this.entries.update(
        ctx.userId,
        running.id,
        {
          end,
          title,
          ...link,
          ...interactionPatch(input),
          initiatedBy: initiators(input, running),
          ...(input.description !== undefined && { description: input.description }),
          ...(input.focus !== undefined && { focus: input.focus }),
        },
        tx,
      );
      if (!updated) throw new NotFoundError('Time entry', running.id);
      await this.afterFinish(ctx, updated, end, done, tx);
      await this.writeToJournal(ctx, updated, tx);
      return updated;
    });
    return this.view(ctx, entry);
  }

  async discard(ctx: RequestContext): Promise<void> {
    const running = await this.entries.findRunning(ctx.userId);
    if (!running) throw new ConflictError('NO_TIMER', 'No timer is running');
    await this.entries.delete(ctx.userId, running.id);
  }

  private async stopForReplacement(
    ctx: RequestContext,
    running: TimeEntry,
    now: Date,
    tx: Tx,
  ): Promise<void> {
    const elapsed = now.getTime() - running.start.getTime();
    if (elapsed > MAX_ENTRY_MS) throw tooLong();
    // A timer replaced within a second was a mis-click, not work.
    if (elapsed < 1000) {
      await this.entries.delete(ctx.userId, running.id, tx);
      return;
    }
    const title = running.title ?? (running.taskIds.length > 0 ? null : 'Untitled');
    const stopped = await this.entries.update(ctx.userId, running.id, { end: now, title }, tx);
    for (const taskId of running.taskIds) {
      await this.commit.recordActivity(ctx, taskId, now, tx);
    }
    if (stopped) await this.writeToJournal(ctx, stopped, tx);
  }

  /**
   * Adds a finished entry to the journal page of its category for the day it started, if that
   * category has automatic journaling on. It happens once, when the entry is finished: editing
   * the entry later leaves the page as it is, since the page can be edited too.
   */
  private async writeToJournal(ctx: RequestContext, entry: TimeEntry, tx: Tx): Promise<void> {
    if (!entry.end) return;
    const tasks = await this.commit.describeTasks(ctx, entry.taskIds, tx);
    const shares = entry.taskIds.length > 0 ? entry.taskIds : [null];
    const categoryIds = new Set(
      shares.map((id) => shareCategory(id ? tasks.get(id) : undefined, entry.categoryId)),
    );
    // One page each, however many of the entry's tasks share a category.
    for (const categoryId of categoryIds) {
      if (!categoryId) continue;
      const category = await this.categories.findById(ctx.userId, categoryId, tx);
      if (!category?.autoJournal) continue;
      await this.journal.append(
        ctx.userId,
        categoryId,
        toDateStringInZone(entry.start, ctx.timezone),
        entry.id,
        tx,
      );
    }
  }

  private async afterFinish(
    ctx: RequestContext,
    entry: TimeEntry,
    end: Date,
    done: string[],
    tx: Tx,
  ): Promise<void> {
    for (const taskId of entry.taskIds) {
      await this.commit.recordActivity(ctx, taskId, end, tx);
    }
    for (const taskId of done) {
      await this.commit.completeTask(
        ctx,
        taskId,
        { at: end, note: entry.description ?? entry.title },
        tx,
      );
    }
  }

  private async assertPeople(ctx: RequestContext, input: InteractionInput, tx: Tx) {
    if (input.personIds?.length) await this.people.assertExist(ctx.userId, input.personIds, tx);
    await this.mediums.assertExists(ctx.userId, input.medium, tx);
  }

  /** Works out the tasks and category an entry will have after `input` is applied. */
  private async resolveLink(
    ctx: RequestContext,
    input: LinkInput,
    current: TimeEntry | null,
    tx: Tx,
  ): Promise<Link & { newTaskId: string | null }> {
    const had = current?.taskIds ?? [];
    let taskIds = input.taskIds ?? had;
    // A single `taskId` replaces the list. Naming the first task again, which is what a
    // client that knows of only one does when saving, leaves the list as it is.
    if (input.taskId === null) taskIds = [];
    else if (input.taskId !== undefined && input.taskId !== had[0]) taskIds = [input.taskId];
    let newTaskId: string | null = null;
    if (input.newTask) {
      const { name, goalId = null } = input.newTask;
      // A new task without a goal keeps the category chosen for it.
      const categoryId = goalId ? null : (input.categoryId ?? null);
      if (categoryId) await this.assertUsableCategory(ctx, categoryId, tx);
      newTaskId = await this.commit.createTask(ctx, { name, goalId, categoryId }, tx);
      taskIds = [...(input.taskIds ?? []), newTaskId];
    }
    const tasks = await this.commit.describeTasks(ctx, taskIds, tx);
    const unknown = taskIds.find((id) => !tasks.has(id) && !had.includes(id));
    if (unknown) throw new NotFoundError('Task', unknown);
    // A task under a goal brings its category with it, and so does one without a goal that
    // has its own. If they all do, the entry needs none; otherwise it keeps its choice.
    const allBring =
      taskIds.length > 0 &&
      taskIds.every((id) => {
        const task = tasks.get(id);
        return !task || task.goalId || task.categoryId;
      });
    const taskShares = sharesAfter(input, current, taskIds);
    if (allBring) return { taskIds, taskShares, categoryId: null, newTaskId };

    const categoryId =
      input.categoryId !== undefined ? input.categoryId : (current?.categoryId ?? null);
    if (categoryId && categoryId !== current?.categoryId) {
      await this.assertUsableCategory(ctx, categoryId, tx);
    }
    return { taskIds, taskShares, categoryId, newTaskId };
  }

  /**
   * Time with people that would otherwise have no category counts as talking. Tasks that bring
   * their own category (or their goal's) decide it themselves.
   */
  private async categorised(
    ctx: RequestContext,
    link: Link,
    personIds: readonly string[] | undefined,
    tx: Tx,
  ): Promise<Link> {
    if (link.categoryId || !personIds?.length) return link;
    const tasks = await this.commit.describeTasks(ctx, link.taskIds, tx);
    const allBring =
      link.taskIds.length > 0 &&
      link.taskIds.every((id) => {
        const task = tasks.get(id);
        return !task || task.goalId || task.categoryId;
      });
    if (allBring) return link;
    const found = (await this.categories.list(ctx.userId)).find(
      (c) => !c.archivedAt && isWithPeople(c),
    );
    return found ? { ...link, categoryId: found.id } : link;
  }

  private async assertUsableCategory(ctx: RequestContext, categoryId: string, tx: Tx) {
    const category = await this.categories.findById(ctx.userId, categoryId, tx);
    if (!category) throw new NotFoundError('Category', categoryId);
    if (category.archivedAt) {
      throw new ConflictError('CATEGORY_ARCHIVED', 'That category is archived');
    }
  }

  private async views(ctx: RequestContext, entries: TimeEntry[]): Promise<EntryView[]> {
    if (entries.length === 0) return [];
    // An entry at the edge of the list may overlap one outside it, so look a bit wider.
    const from = new Date(Math.min(...entries.map((e) => e.start.getTime())));
    const ends = entries.map((e) => e.end?.getTime() ?? Infinity);
    const latest = Math.max(...ends);
    const to = latest === Infinity ? null : new Date(latest);
    const overlapping = overlappingIds(await this.entries.listOverlapping(ctx.userId, from, to));
    const tasks = await this.commit.describeTasks(
      ctx,
      entries.flatMap((e) => e.taskIds),
    );
    return entries.map((entry) => {
      const weights = taskWeights(entry);
      const found = entry.taskIds.flatMap((id, i) => {
        const task = tasks.get(id);
        const share = weights[i] ?? 0;
        return task
          ? [{ ...task, share, shareCategoryId: shareCategory(task, entry.categoryId) }]
          : [];
      });
      // A task that can't be found leaves its part to the rest.
      const total = found.reduce((sum, t) => sum + t.share, 0);
      const shares = found.map((t) => ({ ...t, share: t.share / total }));
      const [first] = shares;
      return {
        ...entry,
        task: first ?? null,
        tasks: shares,
        categoryId: first ? first.shareCategoryId : entry.categoryId,
        overlaps: overlapping.has(entry.id),
      };
    });
  }

  private async view(ctx: RequestContext, entry: TimeEntry): Promise<EntryView> {
    const [view] = await this.views(ctx, [entry]);
    if (!view) throw new Error('Entry view was not resolved');
    return view;
  }

  private async load(ctx: RequestContext, id: string, tx?: Tx): Promise<TimeEntry> {
    const entry = await this.entries.findById(ctx.userId, id, tx);
    if (!entry) throw new NotFoundError('Time entry', id);
    return entry;
  }
}

const reasonOf = (err: ConflictError) => (err.details as { reason?: string }).reason;

const tooLong = () =>
  new ConflictError(
    'TIMER_TOO_LONG',
    'This timer has been running for more than 24 hours. Say when the work actually ended.',
  );
