import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { StoredChange, StoredPlan, StoredTarget, StoredWritten } from '../domain/types.js';

export type TargetDoc = StoredTarget & { _id: string; userId: string };
export type ChangeDoc = StoredChange & { _id: string; userId: string };
export type WrittenDoc = StoredWritten & { _id: string; userId: string };
export type ReviewedDoc = { _id: string; userId: string; week: string; at: string };
export type PlanDoc = Omit<StoredPlan, 'id'> & { _id: string; userId: string };

const userId = { type: String, required: true } as const;
const nullable = { type: String, default: null } as const;

export function createReviewModels(conn: Connection): {
  targets: Model<TargetDoc>;
  changes: Model<ChangeDoc>;
  reviewed: Model<ReviewedDoc>;
  plans: Model<PlanDoc>;
  written: Model<WrittenDoc>;
} {
  const required = { type: String, required: true } as const;
  const minutes = { type: Number, default: null } as const;

  const target = new Schema<TargetDoc>(
    {
      _id: idField,
      userId,
      goalId: required,
      week: required,
      kind: { type: String, default: 'goal' },
      minutes: { type: Number, default: null },
      lines: {
        type: [{ _id: false, text: String, done: Boolean }],
        default: [],
      },
      main: { type: Boolean, default: false },
    },
    baseSchemaOptions,
  );
  target.index({ userId: 1, week: 1, goalId: 1 }, { unique: true });

  const change = new Schema<ChangeDoc>(
    {
      _id: idField,
      userId,
      goalId: required,
      week: required,
      at: required,
      kind: required,
      fromMinutes: minutes,
      toMinutes: minutes,
      doneMinutes: { type: Number, default: 0 },
    },
    baseSchemaOptions,
  );
  change.index({ userId: 1, week: 1 });

  const written = new Schema<WrittenDoc>(
    { _id: idField, userId, categoryId: required, week: required, text: required },
    baseSchemaOptions,
  );
  written.index({ userId: 1, week: 1, categoryId: 1 }, { unique: true });

  const reviewed = new Schema<ReviewedDoc>(
    { _id: idField, userId, week: required, at: required },
    baseSchemaOptions,
  );
  reviewed.index({ userId: 1, week: 1 }, { unique: true });

  const plan = new Schema<PlanDoc>(
    {
      _id: idField,
      userId,
      label: { type: String, required: true },
      taskId: nullable,
      goalId: nullable,
      trigger: { type: String, required: true },
      minute: { type: Number, default: null },
      days: { type: [Number], default: [] },
      afterCategoryId: nullable,
      active: { type: Boolean, default: true },
      until: nullable,
    },
    baseSchemaOptions,
  );
  plan.index({ userId: 1 });

  return {
    targets: conn.model<TargetDoc>('ReviewTarget', target, 'review_targets'),
    changes: conn.model<ChangeDoc>('ReviewChange', change, 'review_changes'),
    reviewed: conn.model<ReviewedDoc>('ReviewDone', reviewed, 'review_done'),
    written: conn.model<WrittenDoc>('ReviewWritten', written, 'review_written'),
    plans: conn.model<PlanDoc>('ReviewPlan', plan, 'review_plans'),
  };
}
