import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import { isDuplicateKeyError, toDomain } from '../../../../../shared/db/schema-helpers.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import { ConflictError } from '../../../../../shared/errors/app-error.js';
import type { DateString } from '../../../../../shared/time/dates.js';
import type { NewTaskCompletion, TaskCompletion } from '../../domain/types.js';
import type { TaskCompletionDoc, TaskCompletionModel } from '../../models/task-completion.model.js';
import type { TaskCompletionRepository } from '../task-completion.repository.js';

export class MongoTaskCompletionRepository implements TaskCompletionRepository {
  constructor(private readonly model: TaskCompletionModel) {}

  async create(completion: NewTaskCompletion, tx?: Tx): Promise<TaskCompletion> {
    const { id, ...fields } = completion;
    try {
      const [doc] = await this.model.create([{ _id: id, ...fields }], { session: sessionOf(tx) });
      if (!doc) throw new Error('Completion was not created');
      return toDomain(doc.toObject());
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new ConflictError('ALREADY_COMPLETED', 'This task is already completed on that date');
      }
      throw err;
    }
  }

  async delete(userId: string, taskId: string, date: DateString, tx?: Tx): Promise<boolean> {
    const res = await this.model.deleteOne({ userId, taskId, date }, { session: sessionOf(tx) });
    return res.deletedCount === 1;
  }

  async list(userId: string, taskId: string, from: DateString, to: DateString) {
    const docs = await this.model
      .find({ userId, taskId, date: { $gte: from, $lte: to } })
      .sort({ date: 1 })
      .lean<TaskCompletionDoc[]>();
    return docs.map(toDomain);
  }

  async stats(userId: string, taskId: string, tx?: Tx) {
    const [row] = await this.model
      .aggregate<{ count: number; lastDate: DateString }>([
        { $match: { userId, taskId } },
        { $group: { _id: null, count: { $sum: 1 }, lastDate: { $max: '$date' } } },
      ])
      .session(sessionOf(tx) ?? null);
    return { count: row?.count ?? 0, lastDate: row?.lastDate ?? null };
  }

  async existsOn(userId: string, taskIds: string[], date: DateString, tx?: Tx) {
    if (taskIds.length === 0) return new Set<string>();
    const docs = await this.model
      .find({ userId, taskId: { $in: taskIds }, date }, { taskId: 1 })
      .session(sessionOf(tx) ?? null)
      .lean<{ taskId: string }[]>();
    return new Set(docs.map((d) => d.taskId));
  }

  async doneBetween(userId: string, taskIds: string[], from: DateString, to: DateString) {
    const done = new Map<DateString, Set<string>>();
    if (taskIds.length === 0) return done;
    const docs = await this.model
      .find({ userId, taskId: { $in: taskIds }, date: { $gte: from, $lte: to } })
      .select({ taskId: 1, date: 1 })
      .lean<{ taskId: string; date: DateString }[]>();
    for (const { taskId, date } of docs) {
      done.set(date, (done.get(date) ?? new Set<string>()).add(taskId));
    }
    return done;
  }

  async deleteByTaskIds(userId: string, taskIds: string[], tx?: Tx): Promise<void> {
    if (taskIds.length === 0) return;
    await this.model.deleteMany({ userId, taskId: { $in: taskIds } }, { session: sessionOf(tx) });
  }
}
