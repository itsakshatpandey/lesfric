import type {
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
import type { Clock } from '../../../shared/time/clock.js';
import { addDays, startOfDayInZone, toDateStringInZone } from '../../../shared/time/dates.js';
import { applyDurations, identityOf, mergeDevices } from '../domain/classify.js';
import { defaultRules } from '../domain/defaults.js';
import { focusAfter, isDistraction, totals, visits } from '../domain/distractions.js';
import { freeParts, markAsides, runTimer } from '../domain/engine.js';
import { toSpans } from '../domain/spans.js';
import {
  DEFAULT_SETTINGS,
  type Piece,
  type Rule,
  type Segment,
  type Settings,
} from '../domain/types.js';
import type { ChroniclePort, ConnectPort } from '../ports.js';
import type { CollectRepository } from '../repositories/collect.repository.js';

const HOUR = 60 * 60_000;
/** A stretch can start before midnight or end after it, so a day is read with this margin. */
const MARGIN = 6 * HOUR;

type EntryRow = Awaited<ReturnType<ChroniclePort['listEntries']>>[number];

export class CollectService {
  constructor(
    private readonly repo: CollectRepository,
    private readonly chronicle: ChroniclePort,
    private readonly connect: ConnectPort,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async upload(ctx: RequestContext, { device, upTo, events }: CollectUpload): Promise<void> {
    // Rows from the future come from a wrong device clock and would hold the timer open.
    const latest = this.clock.now().getTime() + 5 * 60_000;
    await this.repo.addEvents(
      ctx.userId,
      device.id,
      events.filter((e) => e.ts <= latest),
    );
    await this.repo.saveDevice({ ...device, userId: ctx.userId, upTo: Math.min(upTo, latest) });
  }

  async day(ctx: RequestContext, date: string): Promise<CollectDayResponse> {
    const dayStart = startOfDayInZone(date, ctx.timezone).getTime();
    const dayEnd = startOfDayInZone(addDays(date, 1), ctx.timezone).getTime();
    const from = new Date(dayStart - MARGIN);
    const to = new Date(dayEnd + MARGIN);

    const { settings, devices, decisions, entries, social, pieces } = await this.read(
      ctx,
      from,
      to,
    );
    const now = this.clock.now().getTime();
    const timeline = runTimer(pieces, settings, now);

    const counted = pieces.reduce(
      (sum, x) => sum + Math.max(0, Math.min(x.end, dayEnd) - Math.max(x.start, dayStart)),
      0,
    );
    const names = new Map(devices.map((d) => [d.id, d.name]));
    const seen = visits(pieces, social, dayStart, dayEnd);
    const inDay = (at: number) => at >= dayStart && at < dayEnd;
    const reviewed = decisions.filter((d) => d.status !== 'interaction');
    const taken = reviewed.map((d) => ({ start: d.start.getTime(), end: d.end.getTime() }));
    const logged = entries.map((e) => ({
      ...e,
      from: e.start.getTime(),
      to: e.end?.getTime() ?? now,
    }));

    const draft = (s: Segment): CollectDraft => {
      const existing = logged.filter((e) => e.from < s.end && e.to > s.start);
      const overlap = existing.reduce(
        (sum, e) => sum + Math.min(e.to, s.end) - Math.max(e.from, s.start),
        0,
      );
      const agrees = existing.every((e) => !s.categoryId || e.categoryId === s.categoryId);
      return {
        start: new Date(s.start).toISOString(),
        end: new Date(s.end).toISOString(),
        label: s.label,
        title: s.rule?.taskId ? null : s.label,
        categoryId: s.rule?.taskId ? null : s.categoryId,
        taskId: s.rule?.taskId ?? null,
        focus: s.focus,
        mixed: s.mixed,
        unmapped: !s.rule,
        match: s.match,
        detours: s.detours.map((d) => ({ label: d.label, seconds: Math.round(d.ms / 1000) })),
        devices: s.devices.map((id) => names.get(id) ?? id),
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
              existing.every((e) => e.focus === this.focusOfEntry(pieces, e, social)))),
      };
    };

    const minMs = settings.confirmMinutes * 60_000;
    const drafts = timeline.segments
      .filter((s) => inDay(s.start))
      .flatMap((s) => {
        const parts = freeParts(s, taken, minMs);
        return parts.map((p) => draft({ ...s, ...p }));
      });
    const leftovers = new Map<string, number>();
    for (const l of timeline.leftovers.filter((l) => inDay(l.at))) {
      leftovers.set(l.label, (leftovers.get(l.label) ?? 0) + l.ms);
    }
    const live = timeline.live && inDay(timeline.live.end) ? timeline.live : null;
    return {
      date,
      live: live && { ...draft(live), pending: live.pending },
      trackedSeconds: Math.round(counted / 1000),
      distractionLog: seen.map((x) => ({
        start: new Date(x.start).toISOString(),
        end: new Date(x.end).toISOString(),
        label: x.label,
        device: names.get(x.device) ?? x.device,
      })),
      affected: this.affected(pieces, entries, social, dayStart, dayEnd),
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
      devices: devices.map((d) => ({ name: d.name, upTo: new Date(d.upTo).toISOString() })),
    };
  }

  async approve(ctx: RequestContext, input: CollectApprove): Promise<void> {
    const { start, end } = this.range(input);
    const earlier = await this.reviewed(ctx, start, end);
    // Sent twice, by a double click or a retry: it has already happened.
    if (earlier.some((d) => d.status === 'approved' && same(d, start, end))) return;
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
    await this.repo.addDecision({
      id: this.ids.next(),
      userId: ctx.userId,
      start,
      end,
      status: 'approved',
      entryIds,
    });
  }

  async discard(ctx: RequestContext, input: CollectDiscard): Promise<void> {
    const { start, end } = this.range(input);
    const earlier = await this.reviewed(ctx, start, end);
    if (earlier.some((d) => same(d, start, end))) return;
    await this.repo.addDecision({
      id: this.ids.next(),
      userId: ctx.userId,
      start,
      end,
      status: 'discarded',
      entryIds: [],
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
    const { pieces, entries, social } = await this.read(
      ctx,
      new Date(dayStart - MARGIN),
      new Date(dayEnd + MARGIN),
    );
    // One asked for by name may have started the evening before.
    const wanted = entryIds
      ? this.affected(pieces, entries, social, dayStart - MARGIN, dayEnd).filter((a) =>
          entryIds.includes(a.id),
        )
      : this.affected(pieces, entries, social, dayStart, dayEnd);
    for (const a of wanted) {
      if (a.focus !== a.next) await this.chronicle.setFocus(ctx, a.id, a.next);
    }
  }

  /** Finished entries that started in [from, to) and had distraction in them. */
  private affected(
    pieces: readonly Piece[],
    entries: EntryRow[],
    social: string | null,
    from: number,
    to: number,
  ): CollectAffected[] {
    return entries.flatMap((e) => {
      const start = e.start.getTime();
      const end = e.end?.getTime();
      // An entry that is itself social media was not distracted from by social media.
      if (!end || start < from || start >= to || (social && e.categoryId === social)) return [];
      const found = totals(visits(pieces, social, start, end));
      const lost = found.reduce((sum, d) => sum + d.ms, 0);
      if (lost < 1000) return [];
      return [
        {
          id: e.id,
          label: e.label,
          start: e.start.toISOString(),
          end: new Date(end).toISOString(),
          focus: e.focus,
          next: focusAfter(start, end, lost),
          seconds: Math.round(lost / 1000),
          by: found.map((d) => ({ label: d.label, seconds: Math.round(d.ms / 1000) })),
        },
      ];
    });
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

  /** Everything between two times: the logs laid on one line, and what is already known. */
  private async read(ctx: RequestContext, from: Date, to: Date) {
    const settings = await this.settings(ctx);
    const [rules, devices, events, decisions, entries, categories] = await Promise.all([
      this.rules(ctx),
      this.repo.devices(ctx.userId),
      this.repo.events(ctx.userId, from, to),
      this.repo.decisions(ctx.userId, from, to),
      this.chronicle.listEntries(ctx, { from, to }),
      this.chronicle.categories(ctx),
    ]);
    const spans = devices.flatMap((device) =>
      toSpans(
        device.id,
        events.filter((e) => e.deviceId === device.id),
        Math.min(device.upTo, to.getTime()),
      ),
    );
    const asides = decisions
      .filter((d) => d.status === 'interaction')
      .map((d) => ({ start: d.start.getTime(), end: d.end.getTime() }));
    const pieces = markAsides(applyDurations(mergeDevices(spans, rules), settings), asides);
    const social = categories.find((c) => c.name.toLowerCase() === 'social media')?.id ?? null;
    return { settings, devices, decisions, entries, social, pieces };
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
    const [devices, events] = await Promise.all([
      this.repo.devices(ctx.userId),
      this.repo.events(ctx.userId, from, now),
    ]);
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

const same = (d: { start: Date; end: Date }, start: Date, end: Date) =>
  d.start.getTime() === start.getTime() && d.end.getTime() === end.getTime();
