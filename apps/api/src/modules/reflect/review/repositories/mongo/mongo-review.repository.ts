import type { PlanRequest } from '@lesfric/contracts';
import type { Connection } from '../../../../../shared/db/mongo.js';
import { createReviewModels } from '../../models/review.models.js';
import type { StoredAim, StoredDecision, StoredPlan } from '../../domain/types.js';
import type { ReviewRepository } from '../review.repository.js';

type Models = ReturnType<typeof createReviewModels>;

const toPlan = (d: PlanRequest & { _id: string }): StoredPlan => ({
  id: d._id,
  label: d.label,
  taskId: d.taskId,
  goalId: d.goalId,
  trigger: d.trigger,
  minute: d.minute,
  days: [...d.days],
  afterCategoryId: d.afterCategoryId,
  active: d.active,
});

export class MongoReviewRepository implements ReviewRepository {
  private constructor(private readonly models: Models) {}

  static async create(conn: Connection) {
    const models = createReviewModels(conn);
    await Promise.all([models.aims.init(), models.plans.init(), models.decisions.init()]);
    return new MongoReviewRepository(models);
  }

  async aimsUpTo(userId: string, week: string): Promise<StoredAim[]> {
    const docs = await this.models.aims
      .find({ userId, week: { $lte: week } })
      .sort({ week: 1 })
      .lean();
    return docs.map(({ goalId, week: w, text, hours, mark }) => ({
      goalId,
      week: w,
      text,
      hours,
      mark,
    }));
  }

  async saveAim(userId: string, id: string, { goalId, week, ...rest }: StoredAim) {
    await this.models.aims.updateOne(
      { userId, goalId, week },
      { $set: rest, $setOnInsert: { _id: id } },
      { upsert: true },
    );
  }

  async plans(userId: string): Promise<StoredPlan[]> {
    const docs = await this.models.plans.find({ userId }).sort({ _id: 1 }).lean();
    return docs.map(toPlan);
  }

  async addPlan(userId: string, id: string, plan: PlanRequest): Promise<StoredPlan> {
    await this.models.plans.create({ _id: id, userId, ...plan });
    return { id, ...plan };
  }

  async updatePlan(userId: string, id: string, plan: PlanRequest): Promise<StoredPlan | null> {
    const res = await this.models.plans.updateOne({ _id: id, userId }, { $set: plan });
    return res.matchedCount ? { id, ...plan } : null;
  }

  async deletePlan(userId: string, id: string) {
    return (await this.models.plans.deleteOne({ _id: id, userId })).deletedCount > 0;
  }

  async decisions(userId: string, limit: number): Promise<StoredDecision[]> {
    const docs = await this.models.decisions
      .find({ userId })
      .sort({ date: -1, _id: -1 })
      .limit(limit)
      .lean();
    return docs.map((d) => ({
      id: d._id,
      goalId: d.goalId,
      action: d.action,
      text: d.text,
      until: d.until,
      date: d.date,
      verdict: d.verdict,
    }));
  }

  async addDecision(userId: string, { id, ...decision }: StoredDecision) {
    await this.models.decisions.create({ _id: id, userId, ...decision });
  }

  async setVerdict(userId: string, id: string, verdict: 'keep' | 'undo') {
    const res = await this.models.decisions.updateOne({ _id: id, userId }, { $set: { verdict } });
    return res.matchedCount > 0;
  }

  async deleteDecision(userId: string, id: string) {
    return (await this.models.decisions.deleteOne({ _id: id, userId })).deletedCount > 0;
  }
}
