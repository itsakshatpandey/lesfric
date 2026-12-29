import type { PlanRequest } from '@lesfric/contracts';
import type { StoredChange, StoredPlan, StoredTarget, StoredWritten } from '../domain/types.js';

export interface ReviewRepository {
  /** Targets of the weeks from `from` to `to`, both Mondays. */
  targets(userId: string, from: string, to: string): Promise<StoredTarget[]>;
  saveTarget(userId: string, id: string, target: StoredTarget): Promise<void>;
  /** Takes the main mark off every target of the week. */
  clearMain(userId: string, week: string): Promise<void>;
  deleteTarget(userId: string, goalId: string, week: string): Promise<boolean>;
  /** The log of those weeks, oldest first. */
  changes(userId: string, from: string, to: string): Promise<StoredChange[]>;
  logChange(userId: string, id: string, change: StoredChange): Promise<void>;
  isReviewed(userId: string, week: string): Promise<boolean>;
  markReviewed(userId: string, id: string, week: string, at: string): Promise<void>;

  plans(userId: string): Promise<StoredPlan[]>;
  addPlan(userId: string, id: string, plan: PlanRequest): Promise<StoredPlan>;
  updatePlan(userId: string, id: string, plan: PlanRequest): Promise<StoredPlan | null>;
  deletePlan(userId: string, id: string): Promise<boolean>;

  written(userId: string, from: string, to: string): Promise<StoredWritten[]>;
  saveWritten(userId: string, id: string, written: StoredWritten): Promise<void>;
  deleteWritten(userId: string, categoryId: string, week: string): Promise<void>;
}
