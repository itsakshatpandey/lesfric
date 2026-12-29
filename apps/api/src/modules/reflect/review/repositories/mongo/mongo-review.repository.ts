import type { PlanRequest } from '@lesfric/contracts';
import type { Connection } from '../../../../../shared/db/mongo.js';
import { createReviewModels } from '../../models/review.models.js';
import type { StoredChange, StoredPlan, StoredTarget, StoredWritten } from '../../domain/types.js';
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
  until: d.until ?? null,
});

export class MongoReviewRepository implements ReviewRepository {
  private constructor(private readonly models: Models) {}

  static async create(conn: Connection) {
    const models = createReviewModels(conn);
    await Promise.all([...Object.values(models).map((m) => m.init())]);
    return new MongoReviewRepository(models);
  }

  async targets(userId: string, from: string, to: string): Promise<StoredTarget[]> {
    const docs = await this.models.targets
      .find({ userId, week: { $gte: from, $lte: to } })
      .sort({ week: 1, _id: 1 })
      .lean();
    return docs.map((d) => ({
      goalId: d.goalId,
      // Targets saved before there were kinds and lines have neither.
      kind: (d.kind as StoredTarget['kind'] | undefined) ?? 'goal',
      week: d.week,
      minutes: d.minutes,
      lines: ((d.lines as StoredTarget['lines'] | undefined) ?? []).map((l) => ({
        text: l.text,
        done: l.done,
      })),
      main: (d.main as boolean | undefined) ?? false,
    }));
  }

  async saveTarget(userId: string, id: string, { goalId, week, ...rest }: StoredTarget) {
    await this.models.targets.updateOne(
      { userId, goalId, week },
      { $set: rest, $setOnInsert: { _id: id } },
      { upsert: true },
    );
  }

  async clearMain(userId: string, week: string) {
    await this.models.targets.updateMany({ userId, week }, { $set: { main: false } });
  }

  async deleteTarget(userId: string, goalId: string, week: string) {
    return (await this.models.targets.deleteOne({ userId, goalId, week })).deletedCount > 0;
  }

  async changes(userId: string, from: string, to: string): Promise<StoredChange[]> {
    const docs = await this.models.changes
      .find({ userId, week: { $gte: from, $lte: to } })
      .sort({ at: 1, _id: 1 })
      .lean();
    return docs.map((d) => ({
      goalId: d.goalId,
      week: d.week,
      at: d.at,
      kind: d.kind,
      fromMinutes: d.fromMinutes,
      toMinutes: d.toMinutes,
      doneMinutes: d.doneMinutes,
    }));
  }

  async logChange(userId: string, id: string, change: StoredChange) {
    await this.models.changes.create({ _id: id, userId, ...change });
  }

  async isReviewed(userId: string, week: string) {
    return (await this.models.reviewed.exists({ userId, week })) !== null;
  }

  async markReviewed(userId: string, id: string, week: string, at: string) {
    await this.models.reviewed.updateOne(
      { userId, week },
      { $setOnInsert: { _id: id, at } },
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

  async written(userId: string, from: string, to: string): Promise<StoredWritten[]> {
    const docs = await this.models.written
      .find({ userId, week: { $gte: from, $lte: to } })
      .sort({ _id: 1 })
      .lean();
    return docs.map(({ categoryId, week, text }) => ({ categoryId, week, text }));
  }

  async saveWritten(userId: string, id: string, { categoryId, week, text }: StoredWritten) {
    await this.models.written.updateOne(
      { userId, categoryId, week },
      { $set: { text }, $setOnInsert: { _id: id } },
      { upsert: true },
    );
  }

  async deleteWritten(userId: string, categoryId: string, week: string) {
    await this.models.written.deleteOne({ userId, categoryId, week });
  }
}
