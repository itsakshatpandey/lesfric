import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { TimeEntry } from '../domain/types.js';

export type TimeEntryDoc = Omit<TimeEntry, 'id'> & { _id: string };
export type TimeEntryModel = Model<TimeEntryDoc>;

export function createTimeEntryModel(conn: Connection): TimeEntryModel {
  const schema = new Schema<TimeEntryDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      title: { type: String, default: null },
      description: { type: String, default: null },
      start: { type: Date, required: true },
      end: { type: Date, default: null },
      taskId: { type: String, default: null },
      categoryId: { type: String, default: null },
      personIds: { type: [String], default: [] },
      medium: {
        type: String,
        enum: ['in_person', 'call', 'video_call', 'text', 'other', null],
        default: null,
      },
      initiatedBy: { type: String, enum: ['me', 'them', 'both', null], default: null },
      topic: { type: String, default: null },
      reason: { type: String, default: null },
      source: { type: String, enum: ['manual', 'timer', 'toggl', 'auto'], required: true },
      externalId: { type: String, default: null },
      reviewState: { type: String, enum: ['accepted', 'proposed', 'rejected'], required: true },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, start: -1 });
  schema.index({ userId: 1, taskId: 1, start: 1 });
  schema.index({ userId: 1, categoryId: 1 });
  schema.index({ userId: 1, personIds: 1 });
  // At most one running timer per user.
  schema.index(
    { userId: 1 },
    {
      unique: true,
      name: 'one_running_timer',
      partialFilterExpression: { end: { $type: 'null' } },
    },
  );
  schema.index(
    { userId: 1, source: 1, externalId: 1 },
    { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } },
  );
  return conn.model<TimeEntryDoc>('TimeEntry', schema, 'time_entries');
}
