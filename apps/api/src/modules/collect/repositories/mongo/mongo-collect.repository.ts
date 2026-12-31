import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { toDomain } from '../../../../shared/db/schema-helpers.js';
import type { CollectDayResponse, CollectTrack } from '@lesfric/contracts';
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
import { eventId } from '../event-id.js';
import type { CollectRepository, SavedDay } from '../collect.repository.js';

const pack = promisify(gzip);
const unpack = promisify(gunzip);

export class MongoCollectRepository implements CollectRepository {
  constructor(private readonly models: CollectModels) {}

  async addEvents(userId: string, deviceId: string, events: readonly Event[]): Promise<void> {
    if (!events.length) return;
    await this.models.events.bulkWrite(
      events.map((event) => {
        const { ts, ...e } = event;
        const _id = eventId(userId, deviceId, event);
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
    return docs.map(({ _id, userId: _, at, ...e }) => ({ ...e, id: _id, ts: at.getTime() }));
  }

  async revisions(userId: string, blocks: readonly number[]) {
    const id = (block: number) => `${userId}:${String(block)}`;
    const docs = await this.models.revisions.find({ _id: { $in: blocks.map(id) } }).lean();
    const counts = new Map(docs.map((d) => [d._id, d.n]));
    return new Map(blocks.map((b) => [b, counts.get(id(b)) ?? 0]));
  }

  async revise(userId: string, block: number): Promise<number> {
    const doc = await this.models.revisions
      .findOneAndUpdate(
        { _id: `${userId}:${String(block)}` },
        { $inc: { n: 1 } },
        { upsert: true, returnDocument: 'after' },
      )
      .lean();
    return doc.n;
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

  async hasAutoRule(userId: string): Promise<boolean> {
    return (await this.models.rules.exists({ userId, auto: true })) !== null;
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
    return docs.map(({ date, print, trackedSeconds, visits }) => ({
      date,
      print,
      trackedSeconds,
      visits,
    }));
  }

  async distractionDates(userId: string, from: string, to: string) {
    const docs = await this.models.distractions
      .find({ userId, date: { $gte: from, $lte: to } }, { date: 1, savedOn: 1 })
      .lean<Pick<DistractionDoc, 'date' | 'savedOn'>[]>();
    return docs.map(({ date, savedOn }) => ({ date, savedOn }));
  }

  async savedDay(userId: string, date: string): Promise<SavedDay | null> {
    // Not lean: that would leave the body as the driver's own kind of buffer.
    const doc = await this.models.days.findById(`${userId}:${date}`);
    if (!doc) return null;
    const day = JSON.parse((await unpack(doc.body)).toString()) as CollectDayResponse;
    return { said: doc.said, heard: doc.heard, at: doc.at.getTime(), day };
  }

  async saveDay(userId: string, date: string, { said, heard, at, day }: SavedDay): Promise<void> {
    const body = await pack(JSON.stringify(day));
    await this.models.days.updateOne(
      { _id: `${userId}:${date}` },
      { $set: { said, heard, at: new Date(at), body } },
      { upsert: true },
    );
  }

  async saveDistractions(userId: string, savedOn: string, log: DistractionLog, print: string) {
    await this.models.distractions.updateOne(
      { _id: `${userId}:${log.date}` },
      { $set: { userId, savedOn, print, ...log } },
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
