import type {
  CollectActivity,
  CollectAllow,
  CollectBlock,
  CollectStart,
  CollectStop,
  CollectTrack,
  CollectLive,
  CollectAffected,
  CollectAppResponse,
  CollectFocus,
  CollectInteraction,
  CollectApprove,
  CollectDayResponse,
  CollectDiscard,
  CollectDraft,
  CollectRuleInput,
  CollectSettingsBody,
  CollectUpload,
} from '@lesfric/contracts';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Logger } from '../../../shared/logger.js';
import type { Clock } from '../../../shared/time/clock.js';
import {
  addDays,
  minDate,
  startOfDayInZone,
  toDateStringInZone,
} from '../../../shared/time/dates.js';
import { fingerprint } from '../../../shared/ids/fingerprint.js';
import { blockOf, blocksIn } from '../domain/blocks.js';
import { applyDurations, identityOf, mergeDevices } from '../domain/classify.js';
import { oneEach } from '../domain/devices.js';
import { defaultRules } from '../domain/defaults.js';
import {
  chargeOf,
  dayFocus,
  focusAfter,
  inOneLine,
  isDistraction,
  pullOf,
  totals,
  visits,
  type DistractionLog,
  type Pull,
  type Visit,
} from '../domain/distractions.js';
import {
  markAsides,
  pulled,
  runTimer,
  summarize,
  type EarlierStart,
  type Timeline,
} from '../domain/engine.js';
import { applyMarks, cutsFor, resolveMarks } from '../domain/marks.js';
import { freeParts } from '../domain/ranges.js';
import { toSpans } from '../domain/spans.js';
import {
  DEFAULT_SETTINGS,
  type Decision,
  type Device,
  type Piece,
  type Rule,
  type Segment,
  type Settings,
} from '../domain/types.js';
import type { ChroniclePort, ConnectPort } from '../ports.js';
import type { CollectRepository, SavedDay } from '../repositories/collect.repository.js';
import { RecentEvents } from './recent-events.js';

const HOUR = 60 * 60_000;
/** A stretch can start before midnight or end after it, so a day is read with this margin. */
const MARGIN = 6 * HOUR;
/** Raw activity is kept 30 days; older days are read from what was stored of them. */
const REPLAY_DAYS = 28;
/** The first day whose raw activity is all still there. */
const firstReplayed = (today: string) => addDays(today, 1 - REPLAY_DAYS);

/** Raise this when distractions are worked out in a new way, so that saved days are done again. */
const LOG_VERSION = 1;
/** How many days are kept in memory as last worked out. */
const MAX_DAYS = 40;

type EntryRow = Awaited<ReturnType<ChroniclePort['listEntries']>>[number];

interface DevicePieces {
  device: Device;
  pieces: Piece[];
  cuts: number[];
  pulls: EarlierStart[];
}

/** Everything a stretch of time is worked out from, but for the raw activity itself. */
type Inputs = Awaited<ReturnType<CollectService['inputs']>>;
type FullRead = Awaited<ReturnType<CollectService['read']>>;

interface Read {
  social: string | null;
  decisions: Decision[];
  entries: EntryRow[];
  pieces: Piece[];
  byDevice: DevicePieces[];
}

/** The pieces, or parts of pieces, inside a range. */
const clip = (pieces: readonly Piece[], { start, end }: { start: number; end: number }) =>
  pieces.flatMap((p) => {
    const from = Math.max(p.start, start);
    const to = Math.min(p.end, end);
    return to > from ? [{ ...p, start: from, end: to }] : [];
  });

/** The devices, and how far each has been heard from as far as a stretch ending at `to` cares. */
const heardFrom = (devices: readonly Device[], to: Date) =>
  devices.map((d) => [d.id, d.name, d.platform, Math.min(d.upTo, to.getTime())]);

const devicesOf = (devices: readonly Device[]): CollectDayResponse['devices'] =>
  devices.map((d) => ({ id: d.id, name: d.name, upTo: new Date(d.upTo).toISOString() }));

/** What `inputs` would have been for a stretch inside the one they were read for. */
function narrowed(inputs: Inputs, from: Date, to: Date): Inputs {
  const blocks = new Set(blocksIn(from, to));
  return {
    ...inputs,
    made: inputs.made.filter((d) => d.start < to && d.end > from),
    marked: inputs.marked.filter((m) => m.start < to && (m.end ? m.end > from : m.start >= from)),
    revisions: new Map([...inputs.revisions].filter(([block]) => blocks.has(block))),
  };
}

/**
 * The time that belongs to categories left out of focus: what was logged under them, and what a
 * device's timer put there. What was logged as something else counts after all, and so does time
 * when another device was on something that counts.
 */
function leftOut(
  categories: Inputs['categories'],
  logged: readonly { from: number; to: number; categoryId: string | null }[],
  stretches: readonly { deviceId: string; segment: Segment }[],
): { start: number; end: number }[] {
  const out = new Set(categories.filter((c) => c.leisure).map((c) => c.id));
  if (!out.size) return [];
  const isOut = (x: { categoryId: string | null }) =>
    x.categoryId !== null && out.has(x.categoryId);
  const entries = logged.map((e) => ({ ...e, start: e.from, end: e.to }));
  const counted = entries.filter((e) => !isOut(e));
  return [
    ...entries.filter(isOut),
    ...stretches
      .filter((x) => isOut(x.segment))
      .flatMap(({ deviceId, segment }) =>
        freeParts(
          segment,
          [
            ...counted,
            ...stretches
              .filter((x) => x.deviceId !== deviceId && !isOut(x.segment))
              .map((x) => x.segment),
          ],
          1,
        ),
      ),
  ];
}

export class CollectService {
  constructor(
    private readonly repo: CollectRepository,
    private readonly chronicle: ChroniclePort,
    private readonly connect: ConnectPort,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    /** Of the running code: a day worked out by another version is done again. */
    private readonly version: string,
    private readonly logger: Pick<Logger, 'info' | 'warn'>,
  ) {
    this.recent = new RecentEvents(repo);
  }

  private readonly recent: RecentEvents;
  private readonly days = new Map<string, SavedDay>();
  /** The days being worked out while an earlier copy was given. */
  private readonly refreshing = new Set<string>();
  /** By user, the date on which the distractions of all days were last looked through. */
  private readonly lookedOn = new Map<string, string>();

  async upload(ctx: RequestContext, { device, upTo, events }: CollectUpload): Promise<void> {
    // Rows from the future come from a wrong device clock and would hold the timer open.
    const latest = this.clock.now().getTime() + 5 * 60_000;
    const real = events.filter((e) => e.ts <= latest);
    await this.repo.addEvents(ctx.userId, device.id, real);
    const blocks = new Map<number, typeof real>();
    for (const e of real) {
      const block = blockOf(e.ts);
      blocks.set(block, [...(blocks.get(block) ?? []), e]);
    }
    // Counted once saved, and also when they were there already: the upload that first brought
    // them may have been cut off before it got here.
    for (const [block, rows] of blocks) {
      const revision = await this.repo.revise(ctx.userId, block);
      this.recent.add(ctx.userId, device.id, block, revision, rows);
    }
    await this.repo.saveDevice({ ...device, userId: ctx.userId, upTo: Math.min(upTo, latest) });
    const oldest = this.clock.now().getTime() - REPLAY_DAYS * 24 * HOUR;
    const dates = new Set(
      real
        .filter((e) => e.ts > oldest)
        .map((e) => toDateStringInZone(new Date(e.ts), ctx.timezone)),
    );
    // Each day is read once for all that follows.
    const reads = new Map<string, FullRead>();
    for (const date of dates) {
      const { from, to } = this.around(ctx, date);
      const read = await this.read(ctx, from, to);
      reads.set(date, read);
      await this.keepTrack(ctx, date, device.id, read);
    }
    await this.keepDistractions(ctx, reads);
    await this.autoApprove(ctx);
  }

  /** A day's edges, and how far around it is read. */
  private around(ctx: RequestContext, date: string) {
    const dayStart = startOfDayInZone(date, ctx.timezone).getTime();
    const dayEnd = startOfDayInZone(addDays(date, 1), ctx.timezone).getTime();
    return { dayStart, dayEnd, from: new Date(dayStart - MARGIN), to: new Date(dayEnd + MARGIN) };
  }

  /**
   * Approves yesterday's and today's drafts whose rule says to. Only what is beyond doubt: no
   * entry and no other device claims any of it, and its own device has been heard from well past
   * its end.
   */
  private async autoApprove(ctx: RequestContext): Promise<void> {
    if (!(await this.repo.hasAutoRule(ctx.userId))) return;
    const today = toDateStringInZone(this.clock.now(), ctx.timezone);
    const idle = (await this.settings(ctx)).idleMinutes * 60_000;
    for (const date of [addDays(today, -1), today]) {
      const { day, autos } = await this.build(ctx, date);
      const heard = new Map(day.devices.map((d) => [d.id, Date.parse(d.upTo)]));
      const overlaps = (a: CollectDraft, b: { start: string; end: string }) =>
        Date.parse(a.start) < Date.parse(b.end) && Date.parse(a.end) > Date.parse(b.start);
      for (const d of autos) {
        const contested =
          d.existing.length > 0 ||
          [...day.drafts, ...day.lives].some((o) => o.deviceId !== d.deviceId && overlaps(d, o));
        if (contested || (heard.get(d.deviceId) ?? 0) < Date.parse(d.end) + idle) continue;
        const detours = d.detours
          .filter((x) => x.counted && x.seconds >= 30)
          .map((x) => `${x.label} ${String(Math.max(1, Math.round(x.seconds / 60)))} min`);
        try {
          await this.approve(ctx, {
            start: d.start,
            end: d.end,
            title: d.title,
            description: detours.length ? `Distracted by ${detours.join(', ')}` : null,
            categoryId: d.categoryId,
            taskId: d.taskId,
            focus: d.focus,
            device: d.deviceId,
          });
        } catch {
          // It stays a draft, to be looked at by hand. The upload itself has succeeded.
        }
      }
    }
  }

  /**
   * Keeps the distractions of the days just heard about, of any earlier ones not kept yet, and
   * once more of the day about to be out of reach, in case something was said about it since.
   */
  private async keepDistractions(
    ctx: RequestContext,
    heard: ReadonlyMap<string, FullRead>,
  ): Promise<void> {
    const today = toDateStringInZone(this.clock.now(), ctx.timezone);
    for (const [date, read] of heard) {
      const print = this.logPrint(ctx, date, read.inputs);
      await this.repo.saveDistractions(
        ctx.userId,
        today,
        this.distractionLog(ctx, date, read),
        print,
      );
    }
    if (this.lookedOn.get(ctx.userId) === today) return;
    const first = firstReplayed(today);
    const saved = new Map(
      (await this.repo.distractionDates(ctx.userId, first, today)).map((d) => [d.date, d.savedOn]),
    );
    const due: string[] = [];
    for (let date = first; date <= today; date = addDays(date, 1)) {
      const last = date === first && saved.get(date) !== today;
      if (!saved.has(date) || last) due.push(date);
    }
    await this.distractionLogs(ctx, due);
    this.lookedOn.set(ctx.userId, today);
  }

  /** The distractions of these days, oldest first: as saved, where nothing about them changed. */
  private async distractionLogs(
    ctx: RequestContext,
    dates: readonly string[],
  ): Promise<DistractionLog[]> {
    const first = dates[0];
    const last = dates.at(-1);
    if (first === undefined || last === undefined) return [];
    const today = toDateStringInZone(this.clock.now(), ctx.timezone);
    const [inputs, saved] = await Promise.all([
      this.inputs(ctx, this.around(ctx, first).from, this.around(ctx, last).to, false),
      this.repo.distractions(ctx.userId, first, last),
    ]);
    const logs: DistractionLog[] = [];
    for (const date of dates) {
      const { from, to } = this.around(ctx, date);
      const own = narrowed(inputs, from, to);
      const print = this.logPrint(ctx, date, own);
      const kept = saved.find((d) => d.date === date);
      if (kept?.print === print) {
        logs.push({ date, trackedSeconds: kept.trackedSeconds, visits: kept.visits });
        continue;
      }
      const log = this.distractionLog(ctx, date, await this.replay(ctx, own, from, to));
      await this.repo.saveDistractions(ctx.userId, today, log, print);
      logs.push(log);
    }
    return logs;
  }

  /** Changes whenever a day's distractions could have. */
  private logPrint(ctx: RequestContext, date: string, inputs: Inputs): string {
    const { settings, rules, known, made, categories, marked, revisions } = inputs;
    const { to } = this.around(ctx, date);
    return fingerprint([
      LOG_VERSION,
      ctx.timezone,
      date,
      settings,
      rules,
      heardFrom(known, to),
      made.filter((d) => d.status === 'interaction'),
      categories.map((c) => [c.id, c.name]),
      marked,
      [...revisions],
    ]);
  }

  private distractionLog(ctx: RequestContext, date: string, read: Read): DistractionLog {
    const { dayStart: from, dayEnd: to } = this.around(ctx, date);
    const tracked = read.pieces.reduce(
      (sum, x) => sum + Math.max(0, Math.min(x.end, to) - Math.max(x.start, from)),
      0,
    );
    return {
      date,
      trackedSeconds: Math.round(tracked / 1000),
      visits: this.visits(read, from, to).map((v) => ({
        start: new Date(v.start),
        end: new Date(v.end),
        label: v.label,
      })),
    };
  }

  private async keepTrack(
    ctx: RequestContext,
    date: string,
    deviceId: string,
    read: FullRead,
  ): Promise<void> {
    const { dayStart, dayEnd } = this.around(ctx, date);
    const own = read.byDevice.find((d) => d.device.id === read.idOf(deviceId));
    if (!own) return;
    const track = this.track(own, read.settings, dayStart, dayEnd);
    if (track.blocks.length) await this.repo.saveTrack(ctx.userId, date, track);
  }

  /** What one device's own timer saw on a day, whatever became of it. */
  private track(
    { device, pieces, cuts, pulls }: DevicePieces,
    settings: Settings,
    dayStart: number,
    dayEnd: number,
  ): CollectTrack {
    const timeline = pulled(runTimer(pieces, settings, this.clock.now().getTime(), cuts), pulls);
    const block = (s: Segment, short: boolean): CollectBlock => {
      const apps = new Map<string, number>();
      for (const p of pieces) {
        const ms = Math.min(p.end, s.end) - Math.max(p.start, s.start);
        const label = p.source ?? p.label;
        if (ms > 0) apps.set(label, (apps.get(label) ?? 0) + ms);
      }
      return {
        start: new Date(s.start).toISOString(),
        end: new Date(s.end).toISOString(),
        label: s.label,
        categoryId: s.categoryId,
        focus: s.focus,
        short,
        apps: [...apps]
          .sort((a, b) => b[1] - a[1])
          .map(([label, ms]) => ({ label, seconds: Math.round(ms / 1000) })),
      };
    };
    const blocks = [
      ...timeline.segments.map((s) => block(s, false)),
      ...timeline.shorts.filter((s) => s.end - s.start >= 1000).map((s) => block(s, true)),
      ...(timeline.live ? [block(timeline.live, false)] : []),
    ]
      .filter((b) => Date.parse(b.start) >= dayStart && Date.parse(b.start) < dayEnd)
      .sort((a, b) => a.start.localeCompare(b.start));
    return { deviceId: device.id, name: device.name, blocks };
  }

  /**
   * A day as last worked out, if nothing it was made from has changed since; else worked out
   * again. What it was made from is compared rather than each change having to say so.
   */
  async day(ctx: RequestContext, date: string): Promise<CollectDayResponse> {
    const { dayStart, from, to } = this.around(ctx, date);
    const key = `${ctx.userId}:${date}`;
    const [inputs, saved] = await Promise.all([
      this.inputs(ctx, from, to),
      this.days.get(key) ?? this.repo.savedDay(ctx.userId, date),
    ]);
    const now = this.clock.now().getTime();
    const idle = inputs.settings.idleMinutes * 60_000;
    const { settings, rules, known, made, entries, categories, marked, revisions } = inputs;
    const said = fingerprint([
      this.version,
      ctx.timezone,
      settings,
      rules,
      made,
      entries,
      categories,
      marked,
      dayStart < now - REPLAY_DAYS * 24 * HOUR,
    ]);
    const heard = fingerprint([
      heardFrom(known, to),
      [...revisions],
      // Until it is over and idle, a day's timer moves with the clock.
      now < to.getTime() + idle ? Math.floor(now / 60_000) : 0,
    ]);
    const work = async () => {
      const { day } = await this.build(ctx, date, inputs);
      const result = { said, heard, at: now, day };
      this.days.delete(key);
      this.days.set(key, result);
      for (const old of this.days.keys()) {
        if (this.days.size <= MAX_DAYS) break;
        this.days.delete(old);
      }
      this.repo.saveDay(ctx.userId, date, result).catch((err: unknown) => {
        this.logger.warn({ err }, 'collect day not saved');
      });
      return day;
    };
    if (saved?.said !== said) return work();
    if (saved.heard === heard) {
      this.days.set(key, saved);
      // A day long over stays as it was, but its devices have been heard from since.
      return { ...saved.day, devices: devicesOf(oneEach(known, []).devices) };
    }
    // Just after a start the raw activity has to be read first. A copy from a moment ago does
    // meanwhile, but only if all that is new came from the devices.
    if (now - saved.at < idle && !this.recent.holds(ctx.userId, from, to, revisions)) {
      if (!this.refreshing.has(key)) {
        this.refreshing.add(key);
        work()
          .catch((err: unknown) => {
            this.logger.warn({ err }, 'collect day not refreshed');
          })
          .finally(() => this.refreshing.delete(key));
      }
      return saved.day;
    }
    return work();
  }

  /** A day as it is shown, and which of its drafts a rule approves by itself. */
  private async build(ctx: RequestContext, date: string, known?: Inputs) {
    const { dayStart, dayEnd, from, to } = this.around(ctx, date);
    const read = await this.replay(ctx, known ?? (await this.inputs(ctx, from, to)), from, to);
    const { settings, devices, decisions, entries, social, pieces, byDevice } = read;
    const now = this.clock.now().getTime();

    const counted = pieces.reduce(
      (sum, x) => sum + Math.max(0, Math.min(x.end, dayEnd) - Math.max(x.start, dayStart)),
      0,
    );
    const names = new Map(devices.map((d) => [d.id, d.name]));
    const seen = this.visits(read, dayStart, dayEnd);
    const affected = this.affected(read, dayStart - MARGIN, dayEnd + MARGIN);
    const inDay = (at: number) => at >= dayStart && at < dayEnd;
    const logged = entries.map((e) => ({
      ...e,
      from: e.start.getTime(),
      to: e.end?.getTime() ?? now,
    }));
    const iso = (at: number) => new Date(at).toISOString();

    const autos: CollectDraft[] = [];
    const draft = (s: Segment, deviceId: string): CollectDraft => {
      const existing = logged.filter((e) => e.from < s.end && e.to > s.start);
      const overlap = existing.reduce(
        (sum, e) => sum + Math.min(e.to, s.end) - Math.max(e.from, s.start),
        0,
      );
      const { by, lost } = chargeOf(
        this.pulls(read, s, { deviceId, key: s.key, categoryId: s.categoryId }),
      );
      const agrees = existing.every((e) => !s.categoryId || e.categoryId === s.categoryId);
      return {
        start: iso(s.start),
        end: iso(s.end),
        label: s.label,
        title: s.rule?.taskId ? null : s.label,
        categoryId: s.rule?.taskId ? null : s.categoryId,
        taskId: s.rule?.taskId ?? null,
        focus: focusAfter(s.start, s.end, lost),
        mixed: s.mixed,
        unmapped: !s.rule,
        match: s.match,
        detours: by.map((d) => ({
          label: d.label,
          seconds: Math.round(d.ms / 1000),
          counted: d.counted,
        })),
        deviceId,
        devices: [names.get(deviceId) ?? deviceId],
        also: s.also,
        existing: existing.map((e) => ({
          id: e.id,
          start: e.start.toISOString(),
          end: e.end?.toISOString() ?? null,
          label: e.label,
          categoryId: e.categoryId,
        })),
        covered:
          overlap >= 0.9 * (s.end - s.start) &&
          (agrees ||
            (social !== null &&
              s.categoryId === social &&
              existing.every(
                (e) =>
                  e.focus === (affected.find((a) => a.id === e.id)?.next ?? 100) ||
                  // As it was counted before every device was.
                  e.focus === this.focusOfEntry(pieces, e, social),
              ))),
      };
    };

    const drafts: CollectDraft[] = [];
    const lives: CollectLive[] = [];
    const leftovers = new Map<string, number>();
    const tracked: CollectTrack[] = [];
    const stretches: { deviceId: string; segment: Segment }[] = [];
    for (const own of byDevice) {
      const id = own.device.id;
      const timeline: Timeline = pulled(runTimer(own.pieces, settings, now, own.cuts), own.pulls);
      for (const segment of [...timeline.segments, ...(timeline.live ? [timeline.live] : [])]) {
        stretches.push({ deviceId: id, segment });
      }
      // Approved time is taken for every device; a discard only for the one it was made on.
      const taken = decisions
        .filter(
          (d) =>
            d.status === 'approved' ||
            (d.status === 'discarded' && (!d.deviceId || d.deviceId === id)),
        )
        .map((d) => ({ start: d.start.getTime(), end: d.end.getTime() }));
      for (const s of timeline.segments.filter((x) => inDay(x.start))) {
        for (const part of freeParts(s, taken, 60_000)) {
          if (part.start === s.start && part.end === s.end) {
            const made = draft(s, id);
            drafts.push(made);
            if (s.rule?.auto && !s.mixed && (made.categoryId || made.taskId)) autos.push(made);
            continue;
          }
          // Part of it has been decided: what is left is worked out again on its own.
          const rest = summarize(clip(own.pieces, part), s.mixed);
          if (rest) drafts.push(draft(rest, id));
        }
      }
      for (const l of timeline.leftovers.filter((x) => inDay(x.at))) {
        leftovers.set(l.label, (leftovers.get(l.label) ?? 0) + l.ms);
      }
      if (timeline.live && inDay(timeline.live.end)) {
        lives.push({
          ...draft(timeline.live, id),
          pending: timeline.live.pending,
          activityId: timeline.live.activityId,
          ownStart: iso(timeline.live.pulledFrom ?? timeline.live.start),
        });
      }
      const track = this.track(own, settings, dayStart, dayEnd);
      if (track.blocks.length) tracked.push(track);
    }
    drafts.sort((a, b) => a.start.localeCompare(b.start));
    lives.sort((a, b) => b.end.localeCompare(a.end));

    const old = dayStart < now - REPLAY_DAYS * 24 * HOUR;
    const made = new Map<string, string>();
    for (const d of decisions) {
      if (d.status === 'approved' && d.deviceId) {
        for (const id of d.entryIds) made.set(id, d.deviceId);
      }
    }

    const day: CollectDayResponse = {
      date,
      live: lives[0] ?? null,
      lives,
      tracked: old ? fullest(await this.repo.tracks(ctx.userId, date)) : tracked,
      entries: logged
        .filter((e) => e.from < dayEnd && e.to > dayStart)
        .map((e) => ({
          id: e.id,
          start: e.start.toISOString(),
          end: e.end?.toISOString() ?? null,
          label: e.label,
          categoryId: e.categoryId,
          focus: e.focus,
          deviceId: made.get(e.id) ?? null,
        })),
      trackedSeconds: Math.round(counted / 1000),
      focus: dayFocus(
        clip(pieces, { start: dayStart, end: dayEnd }),
        seen,
        leftOut(read.inputs.categories, logged, stretches),
      ),
      distractionLog: seen.map((x) => ({
        start: iso(x.start),
        end: iso(x.end),
        label: x.label,
        device: names.get(x.device) ?? x.device,
      })),
      affected: affected.filter((a) => inDay(Date.parse(a.start))),
      distractions: totals(seen).map((d) => ({
        label: d.label,
        seconds: Math.round(d.ms / 1000),
        visits: d.visits,
      })),
      drafts,
      leftovers: [...leftovers]
        .sort((a, b) => b[1] - a[1])
        .map(([label, ms]) => ({ label, seconds: Math.round(ms / 1000) })),
      discarded: decisions
        .filter((d) => d.status === 'discarded' && inDay(d.start.getTime()))
        .map((d) => ({ id: d.id, start: d.start.toISOString(), end: d.end.toISOString() })),
      interactions: decisions
        .filter((d) => d.status === 'interaction' && inDay(d.start.getTime()))
        .map((d) => ({ start: d.start.toISOString(), end: d.end.toISOString() })),
      devices: devicesOf(devices),
    };
    return { day, autos };
  }

  /** Each day's tracked time and every distraction in it, oldest first. */
  async distraction(ctx: RequestContext, first: string, last: string): Promise<DistractionLog[]> {
    const today = toDateStringInZone(this.clock.now(), ctx.timezone);
    const replayed = firstReplayed(today);
    const recent: string[] = [];
    const end = last < today ? last : today;
    for (let date = first > replayed ? first : replayed; date <= end; date = addDays(date, 1)) {
      recent.push(date);
    }
    const [kept, live] = await Promise.all([
      first < replayed
        ? this.repo.distractions(ctx.userId, first, minDate(last, addDays(replayed, -1)))
        : [],
      this.distractionLogs(ctx, recent),
    ]);
    return [...kept, ...live].filter((d) => d.trackedSeconds > 0);
  }

  /** Names what a device is being used for, until its timer ends. */
  async setActivity(ctx: RequestContext, input: CollectActivity): Promise<void> {
    const start = new Date(input.start);
    // Said again, what was in front the first time stays part of the activity.
    const before = (await this.repo.marks(ctx.userId, start, new Date(start.getTime() + 1))).find(
      (m) =>
        m.kind === 'activity' &&
        m.deviceId === input.device &&
        m.start.getTime() === start.getTime(),
    );
    await this.repo.saveMark({
      id: this.ids.next(),
      userId: ctx.userId,
      kind: 'activity',
      deviceId: input.device,
      start,
      end: null,
      title: input.title,
      categoryId: input.categoryId,
      taskId: input.taskId,
      labels: [...new Set([...(before?.labels ?? []), ...input.labels])],
    });
  }

  async deleteActivity(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.repo.deleteMark(ctx.userId, id))) throw new NotFoundError('Activity', id);
  }

  /** Has a timer begin earlier than the device saw it, or with `from` at `own`, undoes that. */
  async start(ctx: RequestContext, input: CollectStart): Promise<void> {
    const own = new Date(input.own);
    const from = new Date(input.from);
    if (from > own) {
      throw new ValidationError('Choose a time before the timer began');
    }
    const match = { kind: 'pull' as const, deviceId: input.device, start: own };
    await this.repo.deleteMarks(ctx.userId, match);
    if (from.getTime() === own.getTime()) return;
    await this.repo.saveMark({
      ...match,
      id: this.ids.next(),
      userId: ctx.userId,
      end: from,
      title: null,
      categoryId: null,
      taskId: null,
      labels: [],
    });
  }

  async stop(ctx: RequestContext, { device, at }: CollectStop): Promise<void> {
    const now = this.clock.now();
    const when = at ? new Date(at) : now;
    if (when > now) throw new ValidationError("A timer can't end in the future");
    await this.repo.saveMark({
      id: this.ids.next(),
      userId: ctx.userId,
      kind: 'stop',
      deviceId: device,
      start: when,
      end: null,
      title: null,
      categoryId: null,
      taskId: null,
      labels: [],
    });
  }

  async allow(ctx: RequestContext, input: CollectAllow): Promise<void> {
    const match = { kind: 'allow' as const, deviceId: input.device, start: new Date(input.start) };
    if (input.counted?.length && input.end) {
      await this.countAgain(ctx, match.start, new Date(input.end), input.counted);
    }
    if (!input.labels.length) return this.repo.deleteMarks(ctx.userId, match);
    await this.repo.saveMark({
      ...match,
      id: this.ids.next(),
      userId: ctx.userId,
      end: input.end ? new Date(input.end) : null,
      title: null,
      categoryId: null,
      taskId: null,
      labels: input.labels,
    });
  }

  /**
   * Takes back earlier choices to leave these out, between two times only. The same stretch may
   * have been chosen for under other times, as when an entry's start was moved since.
   */
  private async countAgain(ctx: RequestContext, from: Date, to: Date, labels: readonly string[]) {
    const start = from.getTime();
    const end = to.getTime();
    const { marks } = await this.read(ctx, new Date(start - MARGIN), new Date(end + MARGIN));
    for (const r of marks) {
      const { mark } = r;
      if (mark.kind !== 'allow' || r.end <= start || r.start >= end) continue;
      if (!mark.labels.some((l) => labels.includes(l))) continue;
      const part = (at: number, until: Date | null, kept = mark.labels) =>
        this.repo.saveMark({
          ...mark,
          id: this.ids.next(),
          start: new Date(at),
          end: until,
          labels: kept,
        });
      await this.repo.deleteMark(ctx.userId, mark.id);
      if (r.start < start) await part(r.start, from);
      const rest = mark.labels.filter((l) => !labels.includes(l));
      if (rest.length) {
        await part(Math.max(r.start, start), new Date(Math.min(r.end, end)), rest);
      }
      if (r.end > end) await part(end, mark.end);
    }
  }

  async approve(ctx: RequestContext, input: CollectApprove): Promise<void> {
    const { start, end } = this.range(input);
    const earlier = (await this.reviewed(ctx, start, end)).filter((d) => d.status === 'approved');
    // Sent twice, by a double click or a retry: it has already happened.
    if (earlier.some((d) => same(d, start, end))) return;
    if (earlier.length) {
      throw new ConflictError('ALREADY_REVIEWED', 'Part of this time has been reviewed already');
    }
    let parts = [{ start: start.getTime(), end: end.getTime() }];
    if (input.freeOnly) {
      const now = this.clock.now().getTime();
      const entries = await this.chronicle.listEntries(ctx, { from: start, to: end });
      parts = freeParts(
        parts[0] as { start: number; end: number },
        entries.map((e) => ({ start: e.start.getTime(), end: e.end?.getTime() ?? now })),
        60_000,
      );
      if (!parts.length) {
        throw new ConflictError('NOTHING_FREE', 'Existing entries already cover all of this');
      }
    }
    const entryIds: string[] = [];
    for (const part of parts) {
      entryIds.push(
        await this.chronicle.importEntry(
          ctx,
          {
            start: new Date(part.start).toISOString(),
            end: new Date(part.end).toISOString(),
            title: input.title || null,
            description: input.description,
            focus: input.focus,
            taskId: input.taskId,
            categoryId: input.categoryId,
            ...(input.personIds && { personIds: input.personIds }),
          },
          `collect:${String(part.start)}`,
        ),
      );
    }
    if (input.trimEntries && !input.freeOnly) {
      for (const id of entryIds) await this.chronicle.takeOver(ctx, id);
    }
    await this.repo.addDecision({
      id: this.ids.next(),
      userId: ctx.userId,
      start,
      end,
      status: 'approved',
      entryIds,
      deviceId: input.device ?? null,
    });
  }

  async discard(ctx: RequestContext, input: CollectDiscard): Promise<void> {
    const { start, end } = this.range(input);
    const earlier = await this.reviewed(ctx, start, end);
    const device = input.device ?? null;
    if (earlier.some((d) => same(d, start, end) && (d.deviceId ?? null) === device)) return;
    await this.repo.addDecision({
      id: this.ids.next(),
      userId: ctx.userId,
      start,
      end,
      status: 'discarded',
      entryIds: [],
      deviceId: device,
    });
  }

  /**
   * Keeps a stretch as an interaction and nothing else. No entry is made for it: it counts as a
   * distraction in whatever surrounds it, including entries already logged over it.
   */
  async interaction(ctx: RequestContext, input: CollectInteraction): Promise<void> {
    const { start, end } = this.range(input);
    const earlier = await this.repo.decisions(ctx.userId, start, end);
    // Sent twice: it has already happened.
    if (earlier.some((d) => d.status === 'interaction' && same(d, start, end))) return;

    const now = this.clock.now().getTime();
    const entries = (await this.chronicle.listEntries(ctx, { from: start, to: end }))
      .map((e) => ({
        id: e.id,
        ms:
          Math.min(e.end?.getTime() ?? now, end.getTime()) -
          Math.max(e.start.getTime(), start.getTime()),
      }))
      .filter((e) => e.ms > 0)
      .sort((a, b) => b.ms - a.ms);
    await this.connect.logInteraction(ctx, {
      personIds: input.personIds,
      start: input.start,
      end: input.end,
      summary: input.summary,
      medium: input.medium,
      timeEntryId: entries[0]?.id ?? null,
    });
    await this.repo.addDecision({
      id: this.ids.next(),
      userId: ctx.userId,
      start,
      end,
      status: 'interaction',
      entryIds: entries.map((e) => e.id),
    });
    if (entries.length) {
      await this.applyFocus(ctx, {
        date: toDateStringInZone(start, ctx.timezone),
        entryIds: entries.map((e) => e.id),
      });
    }
  }

  /**
   * Charges each entry with all the distraction that fell inside it, and saves the focus that
   * leaves. Worked out afresh from the logs every time, so doing it twice changes nothing.
   */
  async applyFocus(ctx: RequestContext, { date, entryIds }: CollectFocus): Promise<void> {
    const dayStart = startOfDayInZone(date, ctx.timezone).getTime();
    const dayEnd = startOfDayInZone(addDays(date, 1), ctx.timezone).getTime();
    const read = await this.read(ctx, new Date(dayStart - MARGIN), new Date(dayEnd + MARGIN));
    // One asked for by name may have started the evening before.
    const wanted = entryIds
      ? this.affected(read, dayStart - MARGIN, dayEnd).filter((a) => entryIds.includes(a.id))
      : this.affected(read, dayStart, dayEnd);
    for (const a of wanted) {
      if (a.focus !== a.next) await this.chronicle.setFocus(ctx, a.id, a.next);
    }
  }

  /**
   * Finished entries that started in [from, to) and had distraction in them, on any device. One
   * that Collect made from a device's draft goes by the draft's own rule there: everything that
   * isn't the main thing. One logged by hand has no main thing to go by, so only what is known
   * to pull attention counts against it.
   */
  private affected(read: Read, from: number, to: number): CollectAffected[] {
    const { social, decisions, byDevice } = read;
    return read.entries.flatMap((e) => {
      const start = e.start.getTime();
      const end = e.end?.getTime();
      if (!end || start < from || start >= to) return [];
      const deviceId =
        decisions.find((d) => d.entryIds.includes(e.id) && d.deviceId)?.deviceId ?? null;
      const own = byDevice.find((d) => d.device.id === deviceId);
      const main = own && summarize(clip(own.pieces, { start, end }), false);
      // An entry that is itself social media was not distracted from by social media.
      if (!main && social && e.categoryId === social) return [];
      const { by, lost } = chargeOf(
        this.pulls(
          read,
          { start, end },
          main ? { deviceId, key: main.key, categoryId: e.categoryId } : null,
        ),
      );
      if (by.reduce((sum, d) => sum + d.ms, 0) < 1000) return [];
      return [
        {
          id: e.id,
          label: e.label,
          start: e.start.toISOString(),
          end: new Date(end).toISOString(),
          focus: e.focus,
          next: focusAfter(start, end, lost),
          seconds: Math.round(lost / 1000),
          by: by.map((d) => ({
            label: d.label,
            seconds: Math.round(d.ms / 1000),
            counted: d.counted,
            at: d.at.map((x) => ({
              start: new Date(x.start).toISOString(),
              end: new Date(x.end).toISOString(),
            })),
          })),
          deviceId,
        },
      ];
    });
  }

  /**
   * Everything that pulled attention away in a stretch, on every device. With a main activity,
   * all else on its own device counts; elsewhere, only what is known to pull attention does.
   */
  private pulls(
    { byDevice, pieces, social }: Pick<Read, 'byDevice' | 'pieces' | 'social'>,
    range: { start: number; end: number },
    main: { deviceId: string | null; key: string; categoryId: string | null } | null,
  ): Pull[] {
    const own = byDevice.find((d) => main && d.device.id === main.deviceId);
    const mine = own
      ? clip(own.pieces, range).filter((p) => p.aside || (!p.helper && p.key !== main?.key))
      : [];
    if (main && social && main.categoryId === social) return mine.map(pullOf);
    const others = byDevice
      .filter((d) => d !== own)
      .flatMap((d) => clip(d.pieces, range))
      .filter(
        (p) => p.key !== main?.key && isDistraction({ ...p, allowed: false, aside: false }, social),
      );
    // A stretch kept as an interaction marks every device: only the one in use then had it.
    const chats = clip(pieces, range).filter((p) => p.aside && p.device !== own?.device.id);
    return [...mine, ...others, ...chats].map(pullOf);
  }

  /** Every visit to a distraction on any device. */
  private visits(
    { byDevice, pieces, social }: Pick<Read, 'byDevice' | 'pieces' | 'social'>,
    from: number,
    to: number,
  ): Visit[] {
    return inOneLine([
      ...byDevice.flatMap((d) =>
        visits(
          d.pieces.map((p) => ({ ...p, aside: false })),
          social,
          from,
          to,
        ),
      ),
      ...visits(
        pieces.filter((p) => p.aside),
        social,
        from,
        to,
      ),
    ]);
  }

  private focusOfEntry(
    pieces: readonly Piece[],
    e: { start: Date; end: Date | null },
    social: string,
  ): number | null {
    if (!e.end) return null;
    const start = e.start.getTime();
    const end = e.end.getTime();
    const lost = pieces.reduce(
      (sum, p) =>
        sum +
        (isDistraction(p, social)
          ? Math.max(0, Math.min(p.end, end) - Math.max(p.start, start))
          : 0),
      0,
    );
    return focusAfter(start, end, lost);
  }

  private async inputs(ctx: RequestContext, from: Date, to: Date, withEntries = true) {
    const [settings, rules, known, made, entries, categories, marked, revisions] =
      await Promise.all([
        this.settings(ctx),
        this.rules(ctx),
        this.repo.devices(ctx.userId),
        this.repo.decisions(ctx.userId, from, to),
        withEntries ? this.chronicle.listEntries(ctx, { from, to }) : [],
        this.chronicle.categories(ctx),
        this.repo.marks(ctx.userId, from, to),
        this.repo.revisions(ctx.userId, blocksIn(from, to)),
      ]);
    return { settings, rules, known, made, entries, categories, marked, revisions };
  }

  private async read(ctx: RequestContext, from: Date, to: Date) {
    return this.replay(ctx, await this.inputs(ctx, from, to), from, to);
  }

  /** Everything between two times: each device's log, all of them on one line, and what is known. */
  private async replay(ctx: RequestContext, inputs: Inputs, from: Date, to: Date) {
    const { settings, rules, known, made, entries, categories, marked, revisions } = inputs;
    const began = performance.now();
    const held = this.recent.holds(ctx.userId, from, to, revisions);
    const sent = await this.recent.read(ctx.userId, from, to, revisions);
    const fetched = performance.now();
    const { devices, events, idOf } = oneEach(known, sent);
    // What was decided or said under an earlier id of a device still holds for it.
    const under = <T extends { deviceId?: string | null | undefined }>(x: T): T =>
      x.deviceId ? { ...x, deviceId: idOf(x.deviceId) } : x;
    const decisions = made.map(under);
    const saved = marked.map(under);
    const spansOf = (device: Device) =>
      toSpans(
        device.id,
        events.filter((e) => e.deviceId === device.id),
        Math.min(device.upTo, to.getTime()),
      );
    const spans = devices.map(spansOf);
    const asides = decisions
      .filter((d) => d.status === 'interaction')
      .map((d) => ({ start: d.start.getTime(), end: d.end.getTime() }));
    const social = categories.find((c) => c.name.toLowerCase() === 'social media')?.id ?? null;
    const lay = (of: (typeof spans)[number]) =>
      markAsides(applyDurations(mergeDevices(of, rules), settings), asides);
    const own = spans.map(lay);
    const marks = resolveMarks(
      saved,
      own.flat().sort((a, b) => a.start - b.start),
      settings,
    );
    const byDevice: DevicePieces[] = devices.map((device, i) => ({
      device,
      pieces: applyMarks(own[i] ?? [], marks, social),
      cuts: cutsFor(marks, device.id),
      pulls: marks
        .filter((r) => r.mark.kind === 'pull' && r.mark.deviceId === device.id)
        .map((r) => ({ own: r.start, from: r.end })),
    }));
    const pieces = applyMarks(lay(spans.flat()), marks, social);
    this.logger.info(
      {
        rows: sent.length,
        fromMemory: held,
        fetchMs: Math.round(fetched - began),
        workMs: Math.round(performance.now() - fetched),
      },
      'collect worked out',
    );
    return {
      inputs,
      settings,
      devices,
      decisions,
      entries,
      social,
      pieces,
      byDevice,
      marks,
      idOf,
    };
  }

  async restore(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.repo.deleteDiscarded(ctx.userId, id))) {
      throw new NotFoundError('Discarded draft', id);
    }
  }

  async rules(ctx: RequestContext): Promise<Rule[]> {
    const saved = await this.repo.settings(ctx.userId);
    if (!saved?.seeded) {
      const categories = await this.chronicle.categories(ctx);
      // Without categories there is nothing to map to yet, so try again next time.
      if (categories.length) {
        for (const rule of defaultRules(categories)) {
          await this.repo.saveRule(ctx.userId, { ...rule, id: this.ids.next() });
        }
        const { seeded: _, ...settings } = saved ?? { ...DEFAULT_SETTINGS, seeded: false };
        await this.repo.saveSettings(ctx.userId, settings, true);
      }
    }
    return this.repo.rules(ctx.userId);
  }

  saveRule(ctx: RequestContext, input: CollectRuleInput): Promise<Rule> {
    return this.repo.saveRule(ctx.userId, {
      ...input,
      label: input.label || null,
      id: this.ids.next(),
    });
  }

  async deleteRule(ctx: RequestContext, id: string): Promise<void> {
    if (!(await this.repo.deleteRule(ctx.userId, id))) throw new NotFoundError('Rule', id);
  }

  /** What was used in the last two weeks, most used first. */
  async apps(ctx: RequestContext): Promise<CollectAppResponse[]> {
    const now = this.clock.now();
    const from = new Date(now.getTime() - 14 * 24 * HOUR);
    const [devices, revisions] = await Promise.all([
      this.repo.devices(ctx.userId),
      this.repo.revisions(ctx.userId, blocksIn(from, now)),
    ]);
    const events = await this.recent.read(ctx.userId, from, now, revisions);
    const totals = new Map<string, CollectAppResponse & { ms: number }>();
    for (const device of devices) {
      const own = events.filter((e) => e.deviceId === device.id);
      for (const span of toSpans(device.id, own, Math.min(device.upTo, now.getTime()))) {
        const match = identityOf(span);
        const key = `${match.by}:${match.value}`;
        const row = totals.get(key) ?? {
          ...match,
          label: match.by === 'app' ? span.name : match.value,
          minutes: 0,
          ms: 0,
        };
        row.ms += span.end - span.start;
        totals.set(key, row);
      }
    }
    return [...totals.values()]
      .filter((r) => r.ms >= 60_000)
      .sort((a, b) => b.ms - a.ms)
      .map(({ ms, ...row }) => ({ ...row, minutes: Math.round(ms / 60_000) }));
  }

  async settings(ctx: RequestContext): Promise<Settings> {
    const saved = await this.repo.settings(ctx.userId);
    if (!saved) return DEFAULT_SETTINGS;
    const { seeded: _, ...settings } = saved;
    return settings;
  }

  async saveSettings(ctx: RequestContext, settings: CollectSettingsBody): Promise<void> {
    const saved = await this.repo.settings(ctx.userId);
    await this.repo.saveSettings(ctx.userId, settings, saved?.seeded ?? false);
  }

  /** Approvals and discards over a time. An interaction there doesn't count as either. */
  private async reviewed(ctx: RequestContext, start: Date, end: Date) {
    const all = await this.repo.decisions(ctx.userId, start, end);
    return all.filter((d) => d.status !== 'interaction');
  }

  private range({ start, end }: { start: string; end: string }): { start: Date; end: Date } {
    const range = { start: new Date(start), end: new Date(end) };
    if (range.end <= range.start) throw new ValidationError('The end has to be after the start');
    return range;
  }
}

/** Of the saved tracks under one device name, the one with the most in it. */
function fullest(tracks: CollectTrack[]): CollectTrack[] {
  const out = new Map<string, CollectTrack>();
  for (const t of tracks) {
    if (t.blocks.length > (out.get(t.name)?.blocks.length ?? 0)) out.set(t.name, t);
  }
  return [...out.values()];
}

const same = (d: { start: Date; end: Date }, start: Date, end: Date) =>
  d.start.getTime() === start.getTime() && d.end.getTime() === end.getTime();
