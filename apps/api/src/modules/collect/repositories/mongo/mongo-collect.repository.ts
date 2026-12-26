import { createHash } from 'node:crypto';
import { toDomain } from '../../../../shared/db/schema-helpers.js';
import type { Decision, Device, Event, Rule, Settings } from '../../domain/types.js';
import type {
  CollectModels,
  DecisionDoc,
  DeviceDoc,
  RuleDoc,
} from '../../models/collect.models.js';
import type { CollectRepository } from '../collect.repository.js';

export class MongoCollectRepository implements CollectRepository {
  constructor(private readonly models: CollectModels) {}

  async addEvents(userId: string, deviceId: string, events: readonly Event[]): Promise<void> {
    if (!events.length) return;
    await this.models.events.bulkWrite(
      events.map(({ ts, ...e }) => {
        // The id is made from the row itself, so a repeated upload lands on the same one.
        const _id = createHash('sha1')
          .update(JSON.stringify([userId, deviceId, ts, e.t, e.app, e.screen, e.site, e.detail]))
          .digest('base64url');
        return {
          updateOne: {
            filter: { _id },
            update: { $setOnInsert: { ...e, userId, deviceId, at: new Date(ts) } },
            upsert: true,
          },
        };
      }),
      { ordered: false },
    );
  }

  async events(userId: string, from: Date, to: Date) {
    const docs = await this.models.events
      .find({ userId, at: { $gte: from, $lt: to } })
      .sort({ at: 1 })
      .lean();
    return docs.map(({ _id, userId: _, at, ...e }) => ({ ...e, ts: at.getTime() }));
  }

  async saveDevice({ id, userId, name, platform, upTo }: Device): Promise<void> {
    await this.models.devices.updateOne(
      { userId, deviceId: id },
      {
        $set: { name, platform },
        $max: { upTo },
        $setOnInsert: { _id: `${userId}:${id}` },
      },
      { upsert: true },
    );
  }

  async devices(userId: string): Promise<Device[]> {
    const docs = await this.models.devices.find({ userId }).lean<DeviceDoc[]>();
    return docs.map((d) => ({
      id: d.deviceId,
      userId: d.userId,
      name: d.name,
      platform: d.platform,
      upTo: d.upTo,
    }));
  }

  async rules(userId: string): Promise<Rule[]> {
    const docs = await this.models.rules.find({ userId }).sort({ _id: 1 }).lean<RuleDoc[]>();
    return docs.map(toRule);
  }

  async saveRule(userId: string, { id, match, ...fields }: Rule): Promise<Rule> {
    const doc = await this.models.rules
      .findOneAndUpdate(
        { userId, 'match.by': match.by, 'match.value': match.value },
        { $set: fields, $setOnInsert: { _id: id } },
        { upsert: true, returnDocument: 'after' },
      )
      .lean<RuleDoc>();
    return toRule(doc);
  }

  async deleteRule(userId: string, id: string): Promise<boolean> {
    return (await this.models.rules.deleteOne({ _id: id, userId })).deletedCount === 1;
  }

  async decisions(userId: string, from: Date, to: Date): Promise<Decision[]> {
    const docs = await this.models.decisions
      .find({ userId, start: { $lt: to }, end: { $gt: from } })
      .sort({ start: 1 })
      .lean<DecisionDoc[]>();
    return docs.map(toDomain);
  }

  async addDecision({ id, ...decision }: Decision): Promise<void> {
    await this.models.decisions.create({ _id: id, ...decision });
  }

  async deleteDiscarded(userId: string, id: string): Promise<boolean> {
    const res = await this.models.decisions.deleteOne({ _id: id, userId, status: 'discarded' });
    return res.deletedCount === 1;
  }

  async settings(userId: string) {
    const doc = await this.models.settings.findById(userId).lean();
    if (!doc) return null;
    const { confirmMinutes, returnMinutes, idleMinutes, seeded } = doc;
    return { confirmMinutes, returnMinutes, idleMinutes, seeded };
  }

  async saveSettings(userId: string, settings: Settings, seeded: boolean): Promise<void> {
    await this.models.settings.updateOne(
      { _id: userId },
      { $set: { ...settings, seeded } },
      { upsert: true },
    );
  }
}

function toRule(d: RuleDoc): Rule {
  return {
    id: d._id,
    match: { by: d.match.by, value: d.match.value },
    kind: d.kind,
    label: d.label,
    categoryId: d.categoryId,
    taskId: d.taskId,
    minMinutes: d.minMinutes,
    shortCategoryId: d.shortCategoryId,
  };
}
