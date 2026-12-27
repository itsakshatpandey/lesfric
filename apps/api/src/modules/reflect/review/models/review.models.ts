import { Schema, type Connection, type Model } from 'mongoose';
import { baseSchemaOptions, idField } from '../../../../shared/db/schema-helpers.js';
import type { StoredAim, StoredDecision, StoredPlan } from '../domain/types.js';

export type AimDoc = StoredAim & { _id: string; userId: string };
export type PlanDoc = Omit<StoredPlan, 'id'> & { _id: string; userId: string };
export type DecisionDoc = Omit<StoredDecision, 'id'> & { _id: string; userId: string };

const userId = { type: String, required: true } as const;
const nullable = { type: String, default: null } as const;

export function createReviewModels(conn: Connection): {
  aims: Model<AimDoc>;
  plans: Model<PlanDoc>;
  decisions: Model<DecisionDoc>;
} {
  const aim = new Schema<AimDoc>(
    {
      _id: idField,
      userId,
      goalId: { type: String, required: true },
      week: { type: String, required: true },
      text: nullable,
      hours: { type: Number, default: null },
      mark: nullable,
    },
    baseSchemaOptions,
  );
  aim.index({ userId: 1, goalId: 1, week: 1 }, { unique: true });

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
    },
    baseSchemaOptions,
  );
  plan.index({ userId: 1 });

  const decision = new Schema<DecisionDoc>(
    {
      _id: idField,
      userId,
      goalId: nullable,
      action: { type: String, required: true },
      text: { type: String, required: true },
      until: nullable,
      date: { type: String, required: true },
      verdict: nullable,
    },
    baseSchemaOptions,
  );
  decision.index({ userId: 1, date: -1 });

  return {
    aims: conn.model<AimDoc>('ReviewAim', aim, 'review_aims'),
    plans: conn.model<PlanDoc>('ReviewPlan', plan, 'review_plans'),
    decisions: conn.model<DecisionDoc>('ReviewDecision', decision, 'review_decisions'),
  };
}
