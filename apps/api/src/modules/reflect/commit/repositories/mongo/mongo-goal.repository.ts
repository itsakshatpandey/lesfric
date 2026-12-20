import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../../shared/time/dates.js';
import type { Goal, NewGoal } from '../../domain/types.js';
import type { GoalDoc, GoalModel } from '../../models/goal.model.js';
import type { GoalFilter, GoalPatch, GoalRepository } from '../goal.repository.js';

function toGoal(doc: GoalDoc): Goal {
  return {
    id: doc._id,
    userId: doc.userId,
    name: doc.name,
    description: doc.description,
    priority: doc.priority,
    isRoot: doc.isRoot,
    isFocused: doc.isFocused ?? false,
    parentGoalId: doc.parentGoalId,
    categoryId: doc.categoryId,
    deadline: doc.deadline,
    status: doc.status,
    statusChangedAt: doc.statusChangedAt,
    statusChangedBy: doc.statusChangedBy,
    lastActivityAt: doc.lastActivityAt,
    autoPauseMode: doc.autoPauseMode,
    autoPauseAfterDays: doc.autoPauseAfterDays,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const ORDER = { priority: 1, createdAt: 1, _id: 1 } as const;

/** The tree is stored as a parent reference plus an `ancestors` array of ids, top-most first. */
export class MongoGoalRepository implements GoalRepository {
  constructor(private readonly model: GoalModel) {}

  async findById(userId: string, id: string, tx?: Tx): Promise<Goal | null> {
    const doc = await this.model
      .findOne({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<GoalDoc>();
    return doc ? toGoal(doc) : null;
  }

  async findByIds(userId: string, ids: string[], tx?: Tx): Promise<Goal[]> {
    const docs = await this.model
      .find({ userId, _id: { $in: ids } })
      .session(sessionOf(tx) ?? null)
      .lean<GoalDoc[]>();
    return docs.map(toGoal);
  }

  async setSubtreeCategory(userId: string, rootId: string, categoryId: string | null, tx: Tx) {
    await this.model.updateMany(
      { userId, $or: [{ _id: rootId }, { ancestors: rootId }] },
      { $set: { categoryId } },
      { session: sessionOf(tx) },
    );
  }

  async clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, categoryId },
      { $set: { categoryId: null } },
      { session: sessionOf(tx) },
    );
  }

  async list(userId: string, filter: GoalFilter): Promise<Goal[]> {
    const docs = await this.model
      .find({
        userId,
        ...(filter.isRoot !== undefined && { isRoot: filter.isRoot }),
        ...(filter.parentGoalId !== undefined && { parentGoalId: filter.parentGoalId }),
        ...(filter.status !== undefined && { status: filter.status }),
      })
      .sort(ORDER)
      .lean<GoalDoc[]>();
    return docs.map(toGoal);
  }

  listAll(userId: string): Promise<Goal[]> {
    return this.list(userId, {});
  }

  async findChildren(userId: string, parentId: string, tx?: Tx): Promise<Goal[]> {
    const docs = await this.model
      .find({ userId, parentGoalId: parentId })
      .sort(ORDER)
      .session(sessionOf(tx) ?? null)
      .lean<GoalDoc[]>();
    return docs.map(toGoal);
  }

  countChildren(userId: string, id: string, tx?: Tx): Promise<number> {
    return this.model.countDocuments({ userId, parentGoalId: id }).session(sessionOf(tx) ?? null);
  }

  async getSubtree(userId: string, rootId: string, tx?: Tx): Promise<Goal[]> {
    const docs = await this.model
      .find({ userId, $or: [{ _id: rootId }, { ancestors: rootId }] })
      .sort(ORDER)
      .session(sessionOf(tx) ?? null)
      .lean<GoalDoc[]>();
    return docs.map(toGoal);
  }

  async getSubtreeIds(userId: string, rootId: string, tx?: Tx): Promise<string[]> {
    const docs = await this.model
      .find({ userId, $or: [{ _id: rootId }, { ancestors: rootId }] }, { _id: 1 })
      .session(sessionOf(tx) ?? null)
      .lean<{ _id: string }[]>();
    return docs.map((d) => d._id);
  }

  async getAncestors(userId: string, goalId: string, tx?: Tx): Promise<Goal[]> {
    return (await this.getAncestorsForMany(userId, [goalId], tx)).get(goalId) ?? [];
  }

  async getAncestorsForMany(
    userId: string,
    goalIds: string[],
    tx?: Tx,
  ): Promise<Map<string, Goal[]>> {
    const out = new Map<string, Goal[]>();
    if (goalIds.length === 0) return out;
    const paths = await this.model
      .find({ userId, _id: { $in: goalIds } }, { ancestors: 1 })
      .session(sessionOf(tx) ?? null)
      .lean<Pick<GoalDoc, '_id' | 'ancestors'>[]>();
    const union = [...new Set(paths.flatMap((p) => p.ancestors))];
    const docs =
      union.length === 0
        ? []
        : await this.model
            .find({ userId, _id: { $in: union } })
            .session(sessionOf(tx) ?? null)
            .lean<GoalDoc[]>();
    const byId = new Map(docs.map((d) => [d._id, toGoal(d)]));
    for (const p of paths) {
      out.set(
        p._id,
        p.ancestors.toReversed().flatMap((id) => byId.get(id) ?? []),
      );
    }
    return out;
  }

  async isDescendant(userId: string, candidateId: string, ofId: string, tx?: Tx) {
    const found = await this.model
      .exists({ _id: candidateId, userId, ancestors: ofId })
      .session(sessionOf(tx) ?? null);
    return found !== null;
  }

  async maxPriority(userId: string, parentGoalId: string | null, tx?: Tx): Promise<number | null> {
    const doc = await this.model
      .findOne({ userId, parentGoalId }, { priority: 1 })
      .sort({ priority: -1 })
      .session(sessionOf(tx) ?? null)
      .lean<{ priority: number }>();
    return doc?.priority ?? null;
  }

  async create(goal: NewGoal, parentGoalId: string | null, tx?: Tx): Promise<Goal> {
    const session = sessionOf(tx);
    let ancestors: string[] = [];
    if (parentGoalId !== null) {
      const parent = await this.model
        .findOne({ _id: parentGoalId, userId: goal.userId }, { ancestors: 1 })
        .session(session ?? null)
        .lean<Pick<GoalDoc, 'ancestors'>>();
      if (!parent) throw new Error(`Parent goal ${parentGoalId} disappeared`);
      ancestors = [...parent.ancestors, parentGoalId];
    }
    const { id, ...fields } = goal;
    const [doc] = await this.model.create([{ _id: id, ...fields, parentGoalId, ancestors }], {
      session,
    });
    if (!doc) throw new Error('Goal was not created');
    return toGoal(doc.toObject());
  }

  async update(userId: string, id: string, patch: GoalPatch, tx?: Tx): Promise<Goal | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .session(sessionOf(tx) ?? null)
      .lean<GoalDoc>();
    return doc ? toGoal(doc) : null;
  }

  async moveSubtree(userId: string, goalId: string, newParentId: string | null, tx: Tx) {
    const session = sessionOf(tx);
    const goal = await this.model
      .findOne({ _id: goalId, userId }, { ancestors: 1 })
      .session(session ?? null)
      .lean<Pick<GoalDoc, 'ancestors'>>();
    if (!goal) throw new Error(`Goal ${goalId} disappeared`);

    let newAncestors: string[] = [];
    if (newParentId !== null) {
      // Writing to the new parent (rather than only reading it) makes two concurrent
      // moves that would form a cycle conflict with each other.
      const parent = await this.model
        .findOneAndUpdate({ _id: newParentId, userId }, { $currentDate: { updatedAt: true } })
        .session(session ?? null)
        .lean<Pick<GoalDoc, 'ancestors'>>();
      if (!parent) throw new Error(`Goal ${newParentId} disappeared`);
      newAncestors = [...parent.ancestors, newParentId];
    }

    await this.model.updateOne(
      { _id: goalId, userId },
      {
        $set: {
          parentGoalId: newParentId,
          ancestors: newAncestors,
          ...(newParentId === null && { isRoot: true }),
        },
      },
      { session },
    );
    // For every descendant, swap the part of the path above the moved goal.
    await this.model.updateMany(
      { userId, ancestors: goalId },
      [
        {
          $set: {
            ancestors: {
              $concatArrays: [
                newAncestors,
                { $slice: ['$ancestors', goal.ancestors.length, 100000] },
              ],
            },
          },
        },
      ],
      { session, updatePipeline: true },
    );
  }

  async setDeadlines(userId: string, updates: { id: string; deadline: DateString }[], tx?: Tx) {
    if (updates.length === 0) return;
    await this.model.bulkWrite(
      updates.map((u) => ({
        updateOne: { filter: { _id: u.id, userId }, update: { $set: { deadline: u.deadline } } },
      })),
      { session: sessionOf(tx) },
    );
  }

  async bulkSetPriority(userId: string, items: { id: string; priority: number }[], tx?: Tx) {
    const res = await this.model.bulkWrite(
      items.map((i) => ({
        updateOne: { filter: { _id: i.id, userId }, update: { $set: { priority: i.priority } } },
      })),
      { session: sessionOf(tx) },
    );
    return res.matchedCount;
  }

  async touchActivity(userId: string, ids: string[], at: Date, tx?: Tx): Promise<string[]> {
    const session = sessionOf(tx);
    await this.model.updateMany(
      { userId, _id: { $in: ids }, lastActivityAt: { $lt: at } },
      { $set: { lastActivityAt: at } },
      { session },
    );
    const paused = await this.model
      .find({ userId, _id: { $in: ids }, status: 'paused' }, { _id: 1 })
      .session(session ?? null)
      .lean<{ _id: string }[]>();
    const pausedIds = paused.map((d) => d._id);
    if (pausedIds.length > 0) {
      await this.model.updateMany(
        { userId, _id: { $in: pausedIds }, status: 'paused' },
        { $set: { status: 'active', statusChangedBy: 'system', statusChangedAt: at } },
        { session },
      );
    }
    return pausedIds;
  }

  async pauseMany(userId: string, goals: Pick<Goal, 'id' | 'lastActivityAt'>[], at: Date) {
    if (goals.length === 0) return 0;
    const res = await this.model.bulkWrite(
      goals.map((g) => ({
        updateOne: {
          filter: { _id: g.id, userId, status: 'active', lastActivityAt: g.lastActivityAt },
          update: { $set: { status: 'paused', statusChangedBy: 'system', statusChangedAt: at } },
        },
      })),
    );
    return res.modifiedCount;
  }

  listUserIdsWithAutoPauseOn(): Promise<string[]> {
    return this.model.distinct('userId', { autoPauseMode: 'on' });
  }

  async deleteMany(userId: string, ids: string[], tx?: Tx): Promise<void> {
    await this.model.deleteMany({ userId, _id: { $in: ids } }, { session: sessionOf(tx) });
  }
}
