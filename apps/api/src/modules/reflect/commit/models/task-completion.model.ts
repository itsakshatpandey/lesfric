import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { TaskCompletion } from '../domain/types.js';

export type TaskCompletionDoc = Omit<TaskCompletion, 'id'> & { _id: string };
export type TaskCompletionModel = Model<TaskCompletionDoc>;

export function createTaskCompletionModel(conn: Connection): TaskCompletionModel {
  const schema = new Schema<TaskCompletionDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      taskId: { type: String, required: true },
      date: { type: String, required: true },
      note: { type: String, default: null },
    },
    { ...baseSchemaOptions, timestamps: { createdAt: true, updatedAt: false } },
  );
  schema.index({ taskId: 1, date: 1 }, { unique: true, name: 'uniq_task_date' });
  schema.index({ userId: 1, date: 1 });
  return conn.model<TaskCompletionDoc>('TaskCompletion', schema, 'task_completions');
}
