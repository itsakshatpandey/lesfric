import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { ScheduledTask } from '../domain/schedule.js';

export type ScheduledTaskDoc = Omit<ScheduledTask, 'id'> & { _id: string };
export type ScheduledTaskModel = Model<ScheduledTaskDoc>;

export function createScheduledTaskModel(conn: Connection): ScheduledTaskModel {
  const schema = new Schema<ScheduledTaskDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      taskId: { type: String, required: true },
      date: { type: String, required: true },
      start: { type: Number, default: null },
      end: { type: Number, default: null },
      source: { type: String, enum: ['app', 'google'], required: true },
      externalId: { type: String, default: null },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, date: 1 });
  schema.index({ userId: 1, taskId: 1 });
  schema.index(
    { userId: 1, source: 1, externalId: 1 },
    { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } },
  );
  return conn.model<ScheduledTaskDoc>('ScheduledTask', schema, 'scheduled_tasks');
}
