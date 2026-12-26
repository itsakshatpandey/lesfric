import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { Task } from '../domain/types.js';

export type TaskDoc = Omit<Task, 'id'> & { _id: string };
export type TaskModel = Model<TaskDoc>;

export function createTaskModel(conn: Connection): TaskModel {
  const recurrence = new Schema(
    {
      type: { type: String, enum: ['daily', 'weekly', 'interval'], required: true },
      daysOfWeek: { type: [Number], default: undefined },
      everyNDays: { type: Number },
    },
    { _id: false, strict: 'throw' },
  );
  const schema = new Schema<TaskDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      goalId: { type: String, default: null },
      categoryId: { type: String, default: null },
      name: { type: String, required: true },
      description: { type: String, default: null },
      kind: { type: String, enum: ['one_off', 'recurring'], required: true },
      status: {
        type: String,
        enum: ['not_started', 'started', 'paused', 'completed', 'cancelled'],
        required: true,
      },
      completedAt: { type: Date, default: null },
      recurrence: { type: recurrence, default: null },
      startsOn: { type: String, default: null },
      completionCount: { type: Number, default: 0 },
      lastCompletedOn: { type: String, default: null },
      priority: { type: Number, required: true },
      deadline: { type: String, default: null },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, goalId: 1, status: 1, priority: 1 });
  schema.index({ userId: 1, deadline: 1, status: 1 });
  return conn.model<TaskDoc>('Task', schema, 'tasks');
}
