import type { ResolveOverlapsResponse } from '@lesfric/contracts';
import type { UnitOfWork } from '../../../../shared/db/unit-of-work.js';
import { ConflictError, NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import { readInitiators } from '../../../../shared/initiators.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import type { CommitApi } from '../../commit/index.js';
import { resolveOverlaps } from '../domain/overlaps.js';
import { MAX_ENTRY_MS } from '../domain/rules.js';
import { snapshot } from '../domain/snapshot.js';
import type { NewTimeEntry, OverlapUndo, TimeEntry } from '../domain/types.js';
import type { EntryRepository } from '../repositories/entry.repository.js';
import type { OverlapUndoRepository } from '../repositories/overlap-undo.repository.js';

const UNDO_TTL_MS = 60 * 60_000;

/** An undo recorded before entries could have several tasks holds a single `taskId`. */
function tasksBefore(entry: NewTimeEntry & { taskId?: string | null }): string[] {
  return (entry as { taskIds?: string[] }).taskIds ?? (entry.taskId ? [entry.taskId] : []);
}

export class OverlapService {
  constructor(
    private readonly entries: EntryRepository,
    private readonly undos: OverlapUndoRepository,
    private readonly commit: CommitApi,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** Keeps one entry as it is and cuts its time out of every entry that overlaps it. */
  async resolve(ctx: RequestContext, keepId: string): Promise<ResolveOverlapsResponse> {
    return this.uow.run(async (tx) => {
      const kept = await this.entries.findById(ctx.userId, keepId, tx);
      if (!kept) throw new NotFoundError('Time entry', keepId);
      const { end } = kept;
      if (!end) throw new ConflictError('TIMER_RUNNING', 'Stop the timer first');

      const others = await this.entries.listOverlapping(ctx.userId, kept.start, end, tx);
      const plan = resolveOverlaps({ id: kept.id, start: kept.start, end }, others);
      const byId = new Map(others.map((e) => [e.id, e]));
      const before: NewTimeEntry[] = [];
      const after: OverlapUndo['after'] = [];
      const get = (id: string) => {
        const entry = byId.get(id);
        if (!entry) throw new Error(`Entry ${id} is not in the overlap set`);
        before.push(snapshot(entry));
        return entry;
      };
      /** A timer may be anonymous while it runs, but not once it has been cut short. */
      const titleFor = (entry: TimeEntry, newEnd: Date | null) =>
        newEnd !== null && !entry.title && entry.taskIds.length === 0 ? 'Untitled' : entry.title;
      const cut = async (entry: TimeEntry, start: Date, newEnd: Date | null) => {
        if (newEnd && newEnd.getTime() - start.getTime() > MAX_ENTRY_MS) {
          throw new ConflictError(
            'TIMER_TOO_LONG',
            'The running timer is more than 24 hours old. Stop it first.',
          );
        }
        const updated = await this.entries.update(
          ctx.userId,
          entry.id,
          { start, end: newEnd, title: titleFor(entry, newEnd) },
          tx,
        );
        if (!updated) throw new NotFoundError('Time entry', entry.id);
        after.push({ id: updated.id, updatedAt: updated.updatedAt });
      };

      for (const id of plan.remove) {
        await this.entries.delete(ctx.userId, get(id).id, tx);
      }
      for (const t of plan.trim) await cut(get(t.id), t.start, t.end);
      for (const s of plan.split) {
        const entry = get(s.id);
        // The left part is finished first, so a running right part doesn't clash with it.
        await cut(entry, entry.start, s.leftEnd);
        const right = await this.entries.create(
          {
            ...snapshot(entry),
            id: this.ids.next(),
            start: s.rightStart,
            end: s.rightEnd,
            title: titleFor(entry, s.rightEnd),
            externalId: null,
          },
          tx,
        );
        after.push({ id: right.id, updatedAt: right.updatedAt });
      }

      let undoId: string | null = null;
      if (before.length > 0) {
        undoId = this.ids.next();
        await this.undos.create(
          {
            id: undoId,
            userId: ctx.userId,
            before,
            after,
            expiresAt: new Date(this.clock.now().getTime() + UNDO_TTL_MS),
          },
          tx,
        );
      }
      return {
        undoId,
        trimmed: plan.trim.length,
        split: plan.split.length,
        deleted: plan.remove.length,
      };
    });
  }

  async undo(ctx: RequestContext, undoId: string): Promise<void> {
    await this.uow.run(async (tx) => {
      const undo = await this.undos.take(ctx.userId, undoId, tx);
      if (!undo || undo.expiresAt <= this.clock.now()) throw new NotFoundError('Undo', undoId);

      const current = await this.entries.findByIds(
        ctx.userId,
        undo.after.map((a) => a.id),
        tx,
      );
      const stamps = new Map(current.map((e) => [e.id, e.updatedAt.getTime()]));
      if (undo.after.some((a) => stamps.get(a.id) !== a.updatedAt.getTime())) {
        throw new ConflictError(
          'UNDO_STALE',
          "These entries have changed since, so this can't be undone",
        );
      }

      for (const a of undo.after) await this.entries.delete(ctx.userId, a.id, tx);
      const tasks = await this.commit.describeTasks(ctx, undo.before.flatMap(tasksBefore), tx);
      for (const entry of undo.before) {
        // Its task may have been deleted in the meantime.
        const had = tasksBefore(entry);
        const taskIds = had.filter((id) => tasks.has(id));
        const orphaned = had.length > 0 && taskIds.length === 0;
        await this.entries.create(
          {
            // An undo recorded before Connect has none of the interaction fields.
            ...{ personIds: [], medium: null, initiatedBy: [], topic: null, reason: null },
            ...entry,
            focus: entry.focus ?? null,
            // One recorded before `initiatedBy` became a list holds a single word.
            initiatedBy: readInitiators(entry.initiatedBy, entry.personIds),
            taskIds,
            // Parts are matched to tasks by position, so they go if a task did.
            taskShares: taskIds.length === had.length ? (entry.taskShares ?? null) : null,
            ...(orphaned && { title: entry.title ?? 'Untitled' }),
          },
          tx,
        );
      }
    });
  }
}
