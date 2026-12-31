import { Schema, type Connection, type Model } from 'mongoose';
import { idField } from '../../../shared/db/schema-helpers.js';
import type { CollectBlock } from '@lesfric/contracts';
import type { Decision, Device, Event, Mark, Rule, Settings } from '../domain/types.js';

/** Raw activity is only needed until it has been reviewed. */
const KEEP_EVENTS_SECONDS = 30 * 24 * 60 * 60;

export type EventDoc = Omit<Event, 'ts'> & {
  _id: string;
  userId: string;
  deviceId: string;
  at: Date;
};
export type DeviceDoc = Omit<Device, 'id'> & { _id: string; deviceId: string };
/** Rules saved before `auto` existed lack it. */
export type RuleDoc = Omit<Rule, 'id' | 'auto'> & { _id: string; userId: string; auto?: boolean };
export type DecisionDoc = Omit<Decision, 'id'> & { _id: string };
export type SettingsDoc = Settings & { _id: string; seeded: boolean };

export type MarkDoc = Omit<Mark, 'id'> & { _id: string };
/** A device's tracked day, kept after the raw activity it was made from is gone. */
export interface TrackDoc {
  _id: string;
  userId: string;
  date: string;
  deviceId: string;
  name: string;
  blocks: CollectBlock[];
}

/** A day's distractions, kept after the raw activity they were read from is gone. */
export interface DistractionDoc {
  _id: string;
  userId: string;
  date: string;
  /** The local date it was last worked out on. */
  savedOn: string;
  /** Missing on those saved before 2026-12-31. */
  print?: string;
  trackedSeconds: number;
  visits: { start: Date; end: Date; label: string }[];
}

/** How often a block of raw activity has been added to. */
export interface RevisionDoc {
  _id: string;
  n: number;
}

/** A day as last worked out. It can be made again at any time, so it isn't kept for long. */
export interface DayDoc {
  _id: string;
  said: string;
  heard: string;
  at: Date;
  /** Compressed JSON. */
  body: Buffer;
}

export interface CollectModels {
  revisions: Model<RevisionDoc>;
  days: Model<DayDoc>;
  distractions: Model<DistractionDoc>;
  marks: Model<MarkDoc>;
  tracks: Model<TrackDoc>;
  events: Model<EventDoc>;
  devices: Model<DeviceDoc>;
  rules: Model<RuleDoc>;
  decisions: Model<DecisionDoc>;
  settings: Model<SettingsDoc>;
}

const options = { versionKey: false, strict: 'throw' } as const;

export function createCollectModels(conn: Connection): CollectModels {
  const event = new Schema<EventDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      deviceId: { type: String, required: true },
      at: { type: Date, required: true },
      t: { type: String, required: true },
      app: String,
      name: String,
      site: String,
      screen: String,
      detail: String,
      full: Boolean,
      playing: Boolean,
      since: Number,
    },
    options,
  );
  event.index({ userId: 1, at: 1 });
  event.index({ at: 1 }, { expireAfterSeconds: KEEP_EVENTS_SECONDS });

  const device = new Schema<DeviceDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      deviceId: { type: String, required: true },
      name: { type: String, required: true },
      platform: { type: String, required: true },
      upTo: { type: Number, required: true },
    },
    options,
  );
  device.index({ userId: 1, deviceId: 1 }, { unique: true });

  const rule = new Schema<RuleDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      match: {
        by: { type: String, required: true },
        value: { type: String, required: true },
      },
      kind: { type: String, required: true },
      label: { type: String, default: null },
      categoryId: { type: String, default: null },
      taskId: { type: String, default: null },
      minMinutes: { type: Number, default: null },
      shortCategoryId: { type: String, default: null },
      auto: { type: Boolean, default: false },
    },
    options,
  );
  rule.index({ userId: 1, 'match.by': 1, 'match.value': 1 }, { unique: true });

  const decision = new Schema<DecisionDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      start: { type: Date, required: true },
      end: { type: Date, required: true },
      status: { type: String, enum: ['approved', 'discarded', 'interaction'], required: true },
      entryIds: { type: [String], default: [] },
      deviceId: { type: String, default: null },
    },
    options,
  );
  decision.index({ userId: 1, start: 1 });

  const settings = new Schema<SettingsDoc>(
    {
      _id: idField,
      confirmMinutes: { type: Number, required: true },
      returnMinutes: { type: Number, required: true },
      idleMinutes: { type: Number, required: true },
      seeded: { type: Boolean, default: false },
    },
    options,
  );

  const mark = new Schema<MarkDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      kind: { type: String, enum: ['activity', 'stop', 'allow', 'pull'], required: true },
      deviceId: { type: String, default: null },
      start: { type: Date, required: true },
      end: { type: Date, default: null },
      title: { type: String, default: null },
      categoryId: { type: String, default: null },
      taskId: { type: String, default: null },
      labels: { type: [String], default: [] },
    },
    options,
  );
  mark.index({ userId: 1, start: 1 });

  const track = new Schema<TrackDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      date: { type: String, required: true },
      deviceId: { type: String, required: true },
      name: { type: String, required: true },
      blocks: { type: Schema.Types.Mixed, required: true },
    },
    options,
  );
  track.index({ userId: 1, date: 1 });

  const distraction = new Schema<DistractionDoc>(
    {
      _id: idField,
      userId: { type: String, required: true },
      date: { type: String, required: true },
      savedOn: { type: String, required: true },
      print: String,
      trackedSeconds: { type: Number, required: true },
      visits: { type: Schema.Types.Mixed, required: true },
    },
    options,
  );
  distraction.index({ userId: 1, date: 1 });

  const revision = new Schema<RevisionDoc>(
    { _id: idField, n: { type: Number, required: true } },
    options,
  );

  const day = new Schema<DayDoc>(
    {
      _id: idField,
      said: { type: String, required: true },
      heard: { type: String, required: true },
      at: { type: Date, required: true },
      body: { type: Buffer, required: true },
    },
    options,
  );
  day.index({ at: 1 }, { expireAfterSeconds: KEEP_EVENTS_SECONDS });

  return {
    revisions: conn.model<RevisionDoc>('CollectRevision', revision, 'collect_revisions'),
    days: conn.model<DayDoc>('CollectDay', day, 'collect_days'),
    distractions: conn.model<DistractionDoc>(
      'CollectDistraction',
      distraction,
      'collect_distractions',
    ),
    marks: conn.model<MarkDoc>('CollectMark', mark, 'collect_marks'),
    tracks: conn.model<TrackDoc>('CollectTrack', track, 'collect_tracks'),
    events: conn.model<EventDoc>('CollectEvent', event, 'collect_events'),
    devices: conn.model<DeviceDoc>('CollectDevice', device, 'collect_devices'),
    rules: conn.model<RuleDoc>('CollectRule', rule, 'collect_rules'),
    decisions: conn.model<DecisionDoc>('CollectDecision', decision, 'collect_decisions'),
    settings: conn.model<SettingsDoc>('CollectSettings', settings, 'collect_settings'),
  };
}
