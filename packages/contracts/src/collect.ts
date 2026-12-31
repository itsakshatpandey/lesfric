import { z } from 'zod';
import { DateStringSchema, IdSchema, IsoDateTimeSchema } from './common.js';
import { MediumSchema, PersonIdsSchema } from './people-links.js';

/** One row of a device's log. `ts` is in milliseconds. */
export const CollectEventSchema = z.strictObject({
  ts: z.int().positive(),
  t: z.enum([
    'open',
    'pause',
    'focus',
    'site',
    'screen_off',
    'shutdown',
    'startup',
    'call_start',
    'call_end',
    'idle',
    'active',
    'media',
    'on',
    'off',
    'sleep',
  ]),
  app: z.string().max(200).optional(),
  /** The app's readable name. */
  name: z.string().max(200).optional(),
  site: z.string().max(200).optional(),
  /** The screen inside an Android app. */
  screen: z.string().max(300).optional(),
  /** What is open, where a rule needs it: the project in a code editor. */
  detail: z.string().max(200).optional(),
  full: z.boolean().optional(),
  playing: z.boolean().optional(),
  since: z.int().positive().optional(),
});
export type CollectEvent = z.infer<typeof CollectEventSchema>;

export const CollectUploadSchema = z.strictObject({
  device: z.strictObject({
    id: z.string().regex(/^[\w-]{4,64}$/),
    name: z.string().trim().min(1).max(60),
    platform: z.enum(['android', 'linux']),
  }),
  /** The device has read its history up to here. */
  upTo: z.int().positive(),
  events: z.array(CollectEventSchema).max(2000),
});
export type CollectUpload = z.infer<typeof CollectUploadSchema>;

const MatchSchema = z.strictObject({
  by: z.enum(['app', 'site', 'detail']),
  value: z.string().trim().min(1).max(200),
});

const ruleShape = {
  match: MatchSchema,
  /** `helper` joins whatever is around it, `ignore` is never counted. */
  kind: z.enum(['activity', 'helper', 'ignore']),
  label: z.string().trim().max(100).nullable(),
  categoryId: IdSchema.nullable(),
  taskId: IdSchema.nullable(),
  /** With this set, shorter stretches count as `shortCategoryId` instead. */
  minMinutes: z.number().int().min(1).max(240).nullable(),
  shortCategoryId: IdSchema.nullable(),
  /** Its drafts are approved without asking, when nothing else claims the time. */
  auto: z.boolean().default(false),
};
export const CollectRuleInputSchema = z.strictObject(ruleShape);
export type CollectRuleInput = z.infer<typeof CollectRuleInputSchema>;
export const CollectRuleSchema = z.object({ id: IdSchema, ...ruleShape });
export type CollectRuleResponse = z.infer<typeof CollectRuleSchema>;

export const CollectSettingsSchema = z.strictObject({
  confirmMinutes: z.number().int().min(1).max(60),
  returnMinutes: z.number().min(0.25).max(10),
  idleMinutes: z.number().int().min(1).max(60),
});
export type CollectSettingsBody = z.infer<typeof CollectSettingsSchema>;

export const CollectDayQuerySchema = z.strictObject({ date: DateStringSchema });

export const CollectApproveSchema = z.strictObject({
  start: IsoDateTimeSchema,
  end: IsoDateTimeSchema,
  title: z.string().trim().max(300).nullable(),
  description: z.string().max(5000).nullable(),
  categoryId: IdSchema.nullable(),
  taskId: IdSchema.nullable(),
  focus: z.int().min(0).max(100).nullable(),
  personIds: PersonIdsSchema.optional(),
  /** Leave out the time that existing entries already cover. */
  freeOnly: z.boolean().optional(),
  /** The device whose draft this is. */
  device: z.string().max(64).optional(),
  /** Keep all of it, and cut its time out of the entries already there. */
  trimEntries: z.boolean().optional(),
});
export type CollectApprove = z.infer<typeof CollectApproveSchema>;

export const CollectDiscardSchema = z.strictObject({
  start: IsoDateTimeSchema,
  end: IsoDateTimeSchema,
  /** Only that device's draft is discarded. */
  device: z.string().max(64).optional(),
});
export type CollectDiscard = z.infer<typeof CollectDiscardSchema>;

export const CollectInteractionSchema = z.strictObject({
  start: IsoDateTimeSchema,
  end: IsoDateTimeSchema,
  personIds: PersonIdsSchema.min(1, { error: 'choose at least one person' }),
  summary: z.string().max(5000).nullable(),
  medium: MediumSchema.nullable(),
});
export type CollectInteraction = z.infer<typeof CollectInteractionSchema>;

/** Recalculate entries' focus from the distraction inside them: the day's, or those named. */
export const CollectFocusSchema = z.strictObject({
  date: DateStringSchema,
  entryIds: z.array(IdSchema).max(100).optional(),
});
export type CollectFocus = z.infer<typeof CollectFocusSchema>;

const DeviceIdSchema = z.string().regex(/^[\w-]{4,64}$/);

/** Says what a device is being used for, from `start` until its timer ends. */
export const CollectActivitySchema = z.strictObject({
  device: DeviceIdSchema,
  start: IsoDateTimeSchema,
  title: z.string().trim().min(1).max(300),
  categoryId: IdSchema.nullable(),
  taskId: IdSchema.nullable(),
  /** The app or site in front when this was said: part of the activity, never a distraction. */
  labels: z.array(z.string().max(200)).max(50),
});
export type CollectActivity = z.infer<typeof CollectActivitySchema>;

/** Ends a device's running timer now; what comes next starts a new one. */
export const CollectStopSchema = z.strictObject({
  device: DeviceIdSchema,
  /** An earlier moment to end it at. Now, if left out. */
  at: IsoDateTimeSchema.optional(),
});
export type CollectStop = z.infer<typeof CollectStopSchema>;

/** Has a running timer begin earlier than what the device saw. */
export const CollectStartSchema = z.strictObject({
  device: DeviceIdSchema,
  /** When the device itself saw it begin: `ownStart`. The same as `from` undoes it. */
  own: IsoDateTimeSchema,
  from: IsoDateTimeSchema,
});
export type CollectStart = z.infer<typeof CollectStartSchema>;

/** Which apps are not to count as distraction over a stretch. An empty list counts them all. */
export const CollectAllowSchema = z.strictObject({
  /** Null for every device, as for a time entry that none made. */
  device: DeviceIdSchema.nullable(),
  start: IsoDateTimeSchema,
  /** Null for a running timer: until it ends. */
  end: IsoDateTimeSchema.nullable(),
  labels: z.array(z.string().max(200)).max(100),
  /** Those that do count, to undo an earlier choice that left them out. */
  counted: z.array(z.string().max(200)).max(100).optional(),
});
export type CollectAllow = z.infer<typeof CollectAllowSchema>;

/** `counted` is false for one chosen not to count as distraction. */
export interface CollectDistraction {
  label: string;
  seconds: number;
  counted: boolean;
}

/** A time entry that had distraction in it. */
export interface CollectAffected {
  id: string;
  label: string;
  start: string;
  end: string;
  /** What it has now, and what the distraction leaves. */
  focus: number | null;
  next: number;
  seconds: number;
  /** Each with when it was open, on any device. */
  by: (CollectDistraction & { at: { start: string; end: string }[] })[];
  /** The device it was tracked on, if Collect made it. */
  deviceId: string | null;
}

export interface CollectDraft {
  start: string;
  end: string;
  label: string;
  title: string | null;
  categoryId: string | null;
  taskId: string | null;
  /** 0 to 100: how much of the time went on the activity itself. */
  focus: number;
  mixed: boolean;
  unmapped: boolean;
  /** How to recognise it again, for "always do this". */
  match: { by: 'app' | 'site' | 'detail'; value: string } | null;
  detours: CollectDistraction[];
  deviceId: string;
  devices: string[];
  also: string[];
  existing: {
    id: string;
    start: string;
    end: string | null;
    label: string;
    categoryId: string | null;
  }[];
  /** Existing entries already account for it. */
  covered: boolean;
}

export type CollectLive = CollectDraft & {
  pending: string | null;
  /** Set when it was said what this is. */
  activityId: string | null;
  /** When the device saw it begin, which is later than `start` if it was pulled back. */
  ownStart: string;
};

/** A stretch as a device's own timer saw it, reviewed or not. */
export interface CollectBlock {
  start: string;
  end: string;
  label: string;
  categoryId: string | null;
  focus: number;
  /** Too short to have become a draft. */
  short: boolean;
  apps: { label: string; seconds: number }[];
}

export interface CollectTrack {
  deviceId: string;
  name: string;
  blocks: CollectBlock[];
}

export interface CollectDayResponse {
  date: string;
  /** The most recently active of `lives`. */
  live: CollectLive | null;
  /** One running timer for each device in use. */
  lives: CollectLive[];
  /** Each device's automatic tracking, kept whatever was approved or discarded. */
  tracked: CollectTrack[];
  /** The day's time entries, with the device of those Collect made. */
  entries: {
    id: string;
    start: string;
    end: string | null;
    label: string;
    categoryId: string | null;
    focus: number | null;
    deviceId: string | null;
  }[];
  drafts: CollectDraft[];
  /** All the time counted on this day, across devices. */
  trackedSeconds: number;
  /**
   * Over the time tracked, but for what belongs to categories left out of focus. `null` when
   * nothing else was tracked.
   */
  focus: number | null;
  /** Time on distracting apps and sites, longest first. */
  distractions: { label: string; seconds: number; visits: number }[];
  /** Too short to be a draft. */
  leftovers: { label: string; seconds: number }[];
  discarded: { id: string; start: string; end: string }[];
  /** Every visit to a distraction, oldest first. */
  distractionLog: { start: string; end: string; label: string; device: string }[];
  affected: CollectAffected[];
  /** Stretches kept as interactions only. */
  interactions: { start: string; end: string }[];
  devices: { id: string; name: string; upTo: string }[];
}

export interface CollectAppResponse {
  by: 'app' | 'site' | 'detail';
  value: string;
  label: string;
  minutes: number;
}
