import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { Goal } from '../domain/types.js';

export type GoalDoc = Omit<Goal, 'id' | 'isFocused'> & {
  _id: string;
  ancestors: string[];
  /** Missing on goals saved before there was a focus. */
  isFocused?: boolean;
};
export type GoalModel = Model<GoalDoc>;

export function createGoalModel(conn: Connection): GoalModel {
  const schema = new Schema<GoalDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      name: { type: String, required: true },
      description: { type: String, default: null },
      priority: { type: Number, required: true },
      isRoot: { type: Boolean, required: true },
      isFocused: { type: Boolean, default: false },
      parentGoalId: { type: String, default: null },
      /** Ids of every ancestor, top-most first. */
      ancestors: { type: [String], default: [] },
      categoryId: { type: String, default: null },
      deadline: { type: String, default: null },
      status: { type: String, enum: ['active', 'paused', 'achieved', 'abandoned'], required: true },
      statusChangedAt: { type: Date, required: true },
      statusChangedBy: { type: String, enum: ['user', 'system'], required: true },
      lastActivityAt: { type: Date, required: true },
      autoPauseMode: { type: String, enum: ['inherit', 'on', 'off'], required: true },
      autoPauseAfterDays: { type: Number, default: null },
    },
    baseSchemaOptions,
  );
  schema.index({ userId: 1, parentGoalId: 1, priority: 1 });
  schema.index({ userId: 1, ancestors: 1 });
  schema.index({ userId: 1, isRoot: 1, priority: 1 });
  schema.index({ userId: 1, status: 1, lastActivityAt: 1 });
  schema.index({ userId: 1, deadline: 1 });
  schema.index({ autoPauseMode: 1, userId: 1 });
  return conn.model<GoalDoc>('Goal', schema, 'goals');
}
