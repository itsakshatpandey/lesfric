import { sessionOf } from '../../../../../shared/db/mongo-unit-of-work.js';
import type { Tx } from '../../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../../shared/time/dates.js';
import type { NewScheduledTask, ScheduledTask } from '../../domain/schedule.js';
import type { ScheduledTaskDoc, ScheduledTaskModel } from '../../models/scheduled-task.model.js';
import type { SchedulePatch, ScheduleRepository } from '../schedule.repository.js';

function toItem(doc: ScheduledTaskDoc): ScheduledTask {
  return {
    id: doc._id,
    userId: doc.userId,
    taskId: doc.taskId,
    date: doc.date,
    start: doc.start,
    end: doc.end,
    source: doc.source,
    externalId: doc.externalId,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongoScheduleRepository implements ScheduleRepository {
  constructor(private readonly model: ScheduledTaskModel) {}

  async findById(userId: string, id: string) {
    const doc = await this.model.findOne({ _id: id, userId }).lean<ScheduledTaskDoc>();
    return doc ? toItem(doc) : null;
  }

  async findAllDay(userId: string, taskId: string, date: DateString) {
    const doc = await this.model
      .findOne({ userId, taskId, date, start: null })
      .lean<ScheduledTaskDoc>();
    return doc ? toItem(doc) : null;
  }

  async listBetween(userId: string, from: DateString, to: DateString) {
    const docs = await this.model
      .find({ userId, date: { $gte: from, $lte: to } })
      .sort({ date: 1, start: 1, createdAt: 1, _id: 1 })
      .lean<ScheduledTaskDoc[]>();
    return docs.map(toItem);
  }

  async create(item: NewScheduledTask) {
    const { id, ...fields } = item;
    const doc = await this.model.create({ _id: id, ...fields });
    return toItem(doc.toObject());
  }

  async update(userId: string, id: string, patch: SchedulePatch) {
    const doc = await this.model
      .findOneAndUpdate({ _id: id, userId }, { $set: patch }, { returnDocument: 'after' })
      .lean<ScheduledTaskDoc>();
    return doc ? toItem(doc) : null;
  }

  async delete(userId: string, id: string) {
    const res = await this.model.deleteOne({ _id: id, userId });
    return res.deletedCount > 0;
  }

  async deleteByTaskIds(userId: string, taskIds: string[], tx: Tx) {
    if (taskIds.length === 0) return;
    await this.model.deleteMany({ userId, taskId: { $in: taskIds } }, { session: sessionOf(tx) });
  }
}
