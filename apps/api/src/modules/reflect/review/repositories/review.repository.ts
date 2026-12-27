import type { PlanRequest } from '@lesfric/contracts';
import type { StoredAim, StoredDecision, StoredPlan } from '../domain/types.js';

export interface ReviewRepository {
  /** Every aim set in `week` or before it, oldest first. */
  aimsUpTo(userId: string, week: string): Promise<StoredAim[]>;
  saveAim(userId: string, id: string, aim: StoredAim): Promise<void>;

  plans(userId: string): Promise<StoredPlan[]>;
  addPlan(userId: string, id: string, plan: PlanRequest): Promise<StoredPlan>;
  updatePlan(userId: string, id: string, plan: PlanRequest): Promise<StoredPlan | null>;
  deletePlan(userId: string, id: string): Promise<boolean>;

  /** Newest first. */
  decisions(userId: string, limit: number): Promise<StoredDecision[]>;
  addDecision(userId: string, decision: StoredDecision): Promise<void>;
  setVerdict(userId: string, id: string, verdict: 'keep' | 'undo'): Promise<boolean>;
  deleteDecision(userId: string, id: string): Promise<boolean>;
}
