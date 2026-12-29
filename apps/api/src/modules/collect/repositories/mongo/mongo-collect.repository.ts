import { createHash } from 'node:crypto';
import { toDomain } from '../../../../shared/db/schema-helpers.js';
import type { CollectTrack } from '@lesfric/contracts';
import type { DistractionLog } from '../../domain/distractions.js';
import type { Decision, Device, Event, Mark, Rule, Settings } from '../../domain/types.js';
import type {
  CollectModels,
  DecisionDoc,
  DeviceDoc,
  DistractionDoc,
  MarkDoc,
  RuleDoc,
  TrackDoc,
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

  async marks(userId: string, from: Date, to: Date): Promise<Mark[]> {
    const docs = await this.models.marks
      .find({
        userId,
        start: { $lt: to },
        $or: [{ end: { $gt: from } }, { end: null, start: { $gte: from } }],
      })
      .sort({ start: 1 })
      .lean<MarkDoc[]>();
    return docs.map(toDomain);
  }

  async saveMark({ id, userId, kind, deviceId, start, ...fields }: Mark): Promise<void> {
    await this.models.marks.updateOne(
      { userId, kind, deviceId, start },
      { $set: fields, $setOnInsert: { _id: id } },
      { upsert: true },
    );
  }

  async deleteMark(userId: string, id: string): Promise<boolean> {
    return (await this.models.marks.deleteOne({ _id: id, userId })).deletedCount === 1;
  }

  async deleteMarks(
    userId: string,
    match: Pick<Mark, 'kind' | 'deviceId' | 'start'>,
  ): Promise<void> {
    await this.models.marks.deleteMany({ userId, ...match });
  }

  async tracks(userId: string, date: string): Promise<CollectTrack[]> {
    const docs = await this.models.tracks.find({ userId, date }).lean<TrackDoc[]>();
    return docs.map(({ deviceId, name, blocks }) => ({ deviceId, name, blocks }));
  }

  async saveTrack(userId: string, date: string, { deviceId, name, blocks }: CollectTrack) {
    await this.models.tracks.updateOne(
      { _id: `${userId}:${date}:${deviceId}` },
      { $set: { userId, date, deviceId, name, blocks } },
      { upsert: true },
    );
  }

  async distractions(userId: string, from: string, to: string) {
    const docs = await this.models.distractions
      .find({ userId, date: { $gte: from, $lte: to } })
      .sort({ date: 1 })
      .lean<DistractionDoc[]>();
    return docs.map(({ date, savedOn, trackedSeconds, visits }) => ({
      date,
      savedOn,
      trackedSeconds,
      visits,
    }));
  }

  async saveDistractions(userId: string, savedOn: string, log: DistractionLog): Promise<void> {
    await this.models.distractions.updateOne(
      { _id: `${userId}:${log.date}` },
      { $set: { userId, savedOn, ...log } },
      { upsert: true },
    );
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
    auto: d.auto ?? false,
  };
}
