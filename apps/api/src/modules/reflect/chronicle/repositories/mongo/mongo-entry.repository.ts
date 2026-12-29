import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import { isDuplicateKeyError } from '../../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import { ConflictError } from '../../../../../shared/errors/app-error.js';
import { readInitiators } from '../../../../../shared/initiators.js';
import { MAX_ENTRY_MS } from '../../domain/rules.js';
import { taskWeights } from '../../domain/shares.js';
import type { NewTimeEntry, TimeEntry } from '../../domain/types.js';
import type { TimeEntryDoc, TimeEntryModel } from '../../models/time-entry.model.js';
import type { EntryPatch, EntryRepository } from '../entry.repository.js';

function toEntry(doc: TimeEntryDoc): TimeEntry {
  // Entries from before Connect have `null` or nothing in the interaction fields.
  const personIds = [...((doc.personIds as string[] | null | undefined) ?? [])];
  return {
    id: doc._id,
    userId: doc.userId,
    title: doc.title,
    description: doc.description,
    // Entries from before focus was recorded have none.
    focus: doc.focus ?? null,
    start: doc.start,
    end: doc.end,
    taskIds: [...(doc.taskIds ?? (doc.taskId ? [doc.taskId] : []))],
    taskShares: doc.taskShares?.length ? [...doc.taskShares] : null,
    categoryId: doc.categoryId,
    personIds,
    medium: doc.medium ?? null,
    initiatedBy: readInitiators(doc.initiatedBy, personIds),
    topic: doc.topic ?? null,
    reason: doc.reason ?? null,
    source: doc.source,
    externalId: doc.externalId,
    reviewState: doc.reviewState,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Matches entries covering any part of [from, to). A finished entry is at most 24 h long,
 * which bounds how far back its start can be and keeps the query on the `start` index.
 */
function overlapping(from: Date, to: Date | null) {
  const before = to ? { $lt: to } : {};
  return {
    $or: [
      {
        start: { $gt: new Date(from.getTime() - MAX_ENTRY_MS - 1), ...before },
        end: { $gt: from },
      },
      { end: null, ...(to && { start: { $lt: to } }) },
    ],
  };
}

/** Entries on any of the tasks, older ones with a single `taskId` included. */
function onTasks(taskIds: string[]) {
  return {
    $or: [{ taskIds: { $in: taskIds } }, { taskIds: { $exists: false }, taskId: { $in: taskIds } }],
  };
}

/** `taskId` is kept as the first task, so the list and it never disagree. */
function stored<T extends { taskIds?: string[] }>(fields: T) {
  return fields.taskIds ? { ...fields, taskId: fields.taskIds[0] ?? null } : fields;
}

export class MongoEntryRepository implements EntryRepository {
  constructor(private readonly model: TimeEntryModel) {}

  async findById(userId: string, id: string, tx?: Tx): Promise<TimeEntry | null> {
    const doc = await this.model
      .findOne({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<TimeEntryDoc>();
    return doc ? toEntry(doc) : null;
  }

  async findByIds(userId: string, ids: string[], tx?: Tx): Promise<TimeEntry[]> {
    const docs = await this.model
      .find({ userId, _id: { $in: ids } })
      .session(sessionOf(tx) ?? null)
      .lean<TimeEntryDoc[]>();
    return docs.map(toEntry);
  }

  async findByExternal(userId: string, source: TimeEntry['source'], externalId: string, tx?: Tx) {
    const doc = await this.model
      .findOne({ userId, source, externalId })
      .session(sessionOf(tx) ?? null)
      .lean<TimeEntryDoc>();
    return doc ? toEntry(doc) : null;
  }

  async findRunning(userId: string, tx?: Tx): Promise<TimeEntry | null> {
    const doc = await this.model
      .findOne({ userId, end: null })
      .session(sessionOf(tx) ?? null)
      .lean<TimeEntryDoc>();
    return doc ? toEntry(doc) : null;
  }

  async listOverlapping(userId: string, from: Date, to: Date | null, tx?: Tx) {
    const docs = await this.model
      .find({ userId, ...overlapping(from, to) })
      .sort({ start: -1, _id: -1 })
      .session(sessionOf(tx) ?? null)
      .lean<TimeEntryDoc[]>();
    return docs.map(toEntry);
  }

  async listForTasks(userId: string, taskIds: string[], from: Date, to: Date) {
    if (taskIds.length === 0) return [];
    const docs = await this.model
      .find({
        userId,
        reviewState: 'accepted',
        $and: [onTasks(taskIds), overlapping(from, to)],
      })
      .lean<TimeEntryDoc[]>();
    return docs.map(toEntry);
  }

  async listAccepted(
    userId: string,
    { from, to, withPerson }: { from?: Date; to?: Date; withPerson?: string | true },
  ) {
    const docs = await this.model
      .find({
        userId,
        reviewState: 'accepted',
        ...(from && overlapping(from, to ?? null)),
        ...(withPerson === true
          ? { 'personIds.0': { $exists: true } }
          : withPerson && { personIds: withPerson }),
      })
      .sort({ start: -1, _id: -1 })
      .lean<TimeEntryDoc[]>();
    return docs.map(toEntry);
  }

  async detachPerson(userId: string, personId: string, tx: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, personIds: personId },
      { $pull: { personIds: personId } },
      { session: sessionOf(tx) },
    );
    // Matched on its own: `$pull` fails on the single word older records hold here.
    await this.model.updateMany(
      { userId, initiatedBy: personId },
      { $pull: { initiatedBy: personId } },
      { session: sessionOf(tx) },
    );
  }

  async create(entry: NewTimeEntry, tx?: Tx): Promise<TimeEntry> {
    const { id, ...fields } = entry;
    try {
      const [doc] = await this.model.create([{ _id: id, ...stored(fields) }], {
        session: sessionOf(tx),
      });
      if (!doc) throw new Error('Time entry was not created');
      return toEntry(doc.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err) && entry.end === null) {
        throw new ConflictError('TIMER_RUNNING', 'A timer is already running');
      }
      throw err;
    }
  }

  async update(userId: string, id: string, patch: EntryPatch, tx?: Tx): Promise<TimeEntry | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: stored(patch) }, { returnDocument: 'after' })
      .session(sessionOf(tx) ?? null)
      .lean<TimeEntryDoc>();
    return doc ? toEntry(doc) : null;
  }

  async delete(userId: string, id: string, tx?: Tx): Promise<boolean> {
    const res = await this.model.deleteOne({ _id: id, userId }, { session: sessionOf(tx) });
    return res.deletedCount === 1;
  }

  async msPerTask(userId: string, now: Date): Promise<Map<string, number>> {
    const rows = await this.model.aggregate<{ _id: string; ms: number }>([
      { $match: { userId, reviewState: 'accepted' } },
      {
        $project: {
          ids: {
            $ifNull: [
              '$taskIds',
              { $cond: [{ $eq: [{ $type: '$taskId' }, 'string'] }, ['$taskId'], []] },
            ],
          },
          shares: { $ifNull: ['$taskShares', []] },
          ms: { $subtract: [{ $ifNull: ['$end', now] }, '$start'] },
        },
      },
      { $match: { 'ids.0': { $exists: true } } },
      { $addFields: { count: { $size: '$ids' } } },
      { $unwind: { path: '$ids', includeArrayIndex: 'at' } },
      {
        $project: {
          ids: 1,
          // The chosen part where there is one for every task, and an equal part otherwise.
          share: {
            $multiply: [
              '$ms',
              {
                $cond: [
                  { $eq: [{ $size: '$shares' }, '$count'] },
                  {
                    $divide: [{ $arrayElemAt: ['$shares', '$at'] }, { $sum: '$shares' }],
                  },
                  { $divide: [1, '$count'] },
                ],
              },
            ],
          },
        },
      },
      { $group: { _id: '$ids', ms: { $sum: '$share' } } },
    ]);
    return new Map(rows.map((r) => [r._id, r.ms]));
  }

  async detachTask(
    userId: string,
    task: { id: string; name: string; categoryId: string | null },
    tx: Tx,
  ): Promise<void> {
    const session = sessionOf(tx);
    const docs = await this.model
      .find({ userId, ...onTasks([task.id]) })
      .session(session ?? null)
      .lean<TimeEntryDoc[]>();
    for (const entry of docs.map(toEntry)) {
      const taskIds = entry.taskIds.filter((id) => id !== task.id);
      // The others keep their proportions to each other.
      const weights = taskWeights(entry).filter((_, i) => entry.taskIds[i] !== task.id);
      const left = weights.reduce((a, b) => a + b, 0);
      const alone = taskIds.length === 0;
      await this.model.updateOne(
        { _id: entry.id, userId },
        {
          $set: {
            ...stored({ taskIds }),
            taskShares: entry.taskShares && !alone ? weights.map((w) => w / left) : null,
            ...(alone && entry.title === null && { title: task.name }),
            // A task without a category leaves the entry with whatever category it had.
            ...(alone && task.categoryId && { categoryId: task.categoryId }),
          },
        },
        { session },
      );
    }
  }

  async clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, categoryId },
      { $set: { categoryId: null } },
      { session: sessionOf(tx) },
    );
  }
}
