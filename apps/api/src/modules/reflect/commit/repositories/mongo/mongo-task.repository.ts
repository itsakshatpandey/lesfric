import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../../shared/time/dates.js';
import type { NewTask, Recurrence, Task } from '../../domain/types.js';
import type { TaskDoc, TaskModel } from '../../models/task.model.js';
import type { TaskFilter, TaskPatch, TaskRepository } from '../task.repository.js';

function toRecurrence(raw: Recurrence | null): Recurrence | null {
  if (!raw) return null;
  switch (raw.type) {
    case 'daily':
      return { type: 'daily' };
    case 'weekly':
      return { type: 'weekly', daysOfWeek: [...raw.daysOfWeek] };
    case 'interval':
      return { type: 'interval', everyNDays: raw.everyNDays };
  }
}

function toTask(doc: TaskDoc): Task {
  return {
    id: doc._id,
    userId: doc.userId,
    goalId: doc.goalId,
    categoryId: doc.categoryId ?? null,
    name: doc.name,
    description: doc.description,
    kind: doc.kind,
    status: doc.status,
    completedAt: doc.completedAt,
    recurrence: toRecurrence(doc.recurrence),
    startsOn: doc.startsOn,
    completionCount: doc.completionCount,
    lastCompletedOn: doc.lastCompletedOn,
    priority: doc.priority,
    deadline: doc.deadline,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const ORDER = { goalId: 1, priority: 1, createdAt: 1, _id: 1 } as const;

const filterOf = (filter: TaskFilter = {}) => ({
  ...(filter.status !== undefined && { status: filter.status }),
  ...(filter.kind !== undefined && { kind: filter.kind }),
  ...(filter.unparented && { goalId: null }),
});

export class MongoTaskRepository implements TaskRepository {
  constructor(private readonly model: TaskModel) {}

  async findById(userId: string, id: string, tx?: Tx): Promise<Task | null> {
    const doc = await this.model
      .findOne({ _id: id, userId })
      .session(sessionOf(tx) ?? null)
      .lean<TaskDoc>();
    return doc ? toTask(doc) : null;
  }

  async findByIds(userId: string, ids: string[], tx?: Tx): Promise<Task[]> {
    const docs = await this.model
      .find({ userId, _id: { $in: ids } })
      .session(sessionOf(tx) ?? null)
      .lean<TaskDoc[]>();
    return docs.map(toTask);
  }

  async listByGoals(userId: string, goalIds: string[], filter?: TaskFilter, tx?: Tx) {
    const docs = await this.model
      .find({ userId, goalId: { $in: goalIds }, ...filterOf(filter) })
      .sort(ORDER)
      .session(sessionOf(tx) ?? null)
      .lean<TaskDoc[]>();
    return docs.map(toTask);
  }

  async listAll(userId: string, filter?: TaskFilter): Promise<Task[]> {
    const docs = await this.model
      .find({ userId, ...filterOf(filter) })
      .sort(ORDER)
      .lean<TaskDoc[]>();
    return docs.map(toTask);
  }

  countByGoal(userId: string, goalId: string, tx?: Tx): Promise<number> {
    return this.model.countDocuments({ userId, goalId }).session(sessionOf(tx) ?? null);
  }

  async maxPriority(userId: string, goalId: string | null, tx?: Tx): Promise<number | null> {
    const doc = await this.model
      .findOne({ userId, goalId }, { priority: 1 })
      .sort({ priority: -1 })
      .session(sessionOf(tx) ?? null)
      .lean<{ priority: number }>();
    return doc?.priority ?? null;
  }

  async create(task: NewTask, tx?: Tx): Promise<Task> {
    const { id, ...fields } = task;
    const [doc] = await this.model.create([{ _id: id, ...fields }], { session: sessionOf(tx) });
    if (!doc) throw new Error('Task was not created');
    return toTask(doc.toObject());
  }

  async update(userId: string, id: string, patch: TaskPatch, tx?: Tx): Promise<Task | null> {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .session(sessionOf(tx) ?? null)
      .lean<TaskDoc>();
    return doc ? toTask(doc) : null;
  }

  async reassign(userId: string, taskIds: string[], goalId: string | null, tx?: Tx): Promise<void> {
    await this.model.updateMany(
      { userId, _id: { $in: taskIds } },
      // Under a goal, the goal's category is the one that counts.
      { $set: { goalId, ...(goalId && { categoryId: null }) } },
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

  async setCompletionCache(
    userId: string,
    taskId: string,
    cache: { completionCount: number; lastCompletedOn: DateString | null },
    tx?: Tx,
  ): Promise<void> {
    await this.model.updateOne(
      { _id: taskId, userId },
      { $set: cache },
      { session: sessionOf(tx) },
    );
  }

  async findIdsByGoals(userId: string, goalIds: string[], tx?: Tx): Promise<string[]> {
    const docs = await this.model
      .find({ userId, goalId: { $in: goalIds } }, { _id: 1 })
      .session(sessionOf(tx) ?? null)
      .lean<{ _id: string }[]>();
    return docs.map((d) => d._id);
  }

  async deleteMany(userId: string, ids: string[], tx?: Tx): Promise<void> {
    await this.model.deleteMany({ userId, _id: { $in: ids } }, { session: sessionOf(tx) });
  }
}
