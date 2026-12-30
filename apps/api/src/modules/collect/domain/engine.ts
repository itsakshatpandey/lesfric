import type { Piece, Segment, Settings } from './types.js';

export interface Timeline {
  /** Closed stretches long enough to be drafts. */
  segments: Segment[];
  /** What is going on now, and what it may be turning into. */
  live: (Segment & { pending: string | null }) | null;
  /** Closed stretches too short to be drafts. */
  shorts: Segment[];
  leftovers: { at: number; label: string; ms: number }[];
}

interface Current {
  items: Piece[];
  /** Null while the stretch has no one activity. */
  key: string | null;
  mixed: boolean;
}

/** How the rule made from a user's activity mark is told apart from a saved one. */
export const MARK = 'mark:';

const duration = (p: Piece) => p.end - p.start;
const endOf = (items: readonly Piece[]) => (items.at(-1) as Piece).end;
const startOf = (items: readonly Piece[]) => (items[0] as Piece).start;
const lengthOf = (items: readonly Piece[]) => (items.length ? endOf(items) - startOf(items) : 0);

/** Time in use: unlike `lengthOf`, without the gaps, such as while the screen was off. */
const usedIn = (items: readonly Piece[]) => items.reduce((sum, p) => sum + duration(p), 0);

function timeBy(items: readonly Piece[], of: (p: Piece) => string): [string, number][] {
  const out = new Map<string, number>();
  for (const p of items) out.set(of(p), (out.get(of(p)) ?? 0) + duration(p));
  return [...out].sort((a, b) => b[1] - a[1]);
}

/**
 * The run at the end of `items`: where one activity took over and was not left for longer than
 * a glance since. Returns its first index, or -1.
 */
function latestRun(items: readonly Piece[], glance: number): number {
  let from = -1;
  let key = '';
  for (const [i, p] of items.entries()) {
    if (p.helper) continue;
    if (p.key !== key && (from < 0 || duration(p) >= glance)) {
      from = i;
      key = p.key;
    }
  }
  return from;
}

/** A stretch of pieces as one thing, named after its biggest part. Null if it has no activity. */
export function summarize(items: Piece[], mixed: boolean): Segment | null {
  if (!items.length || items.every((p) => p.aside)) return null;
  return { ...segment({ items, key: null, mixed: true }), mixed };
}

function segment(current: Current): Segment {
  const { items, mixed } = current;
  const own = items.filter((p) => !p.helper && (mixed || p.key === current.key));
  const biggest = timeBy(own.length ? own : items, (p) => p.key)[0]?.[0];
  const main = items.find((p) => p.key === biggest) ?? items[0];
  if (!main) throw new Error('A stretch has at least one piece');
  const start = startOf(items);
  const end = endOf(items);
  const distracted = items.filter((p) => p.aside || (!p.helper && p.key !== main.key));
  const counted = distracted.filter((p) => !p.allowed);
  const lost = counted.reduce((sum, p) => sum + duration(p), 0);
  const detours = new Map<string, Segment['detours'][number]>();
  for (const p of distracted) {
    const label = p.source ?? p.label;
    const row = detours.get(label) ?? { label, ms: 0, counted: false };
    row.ms += duration(p);
    row.counted ||= !p.allowed;
    detours.set(label, row);
  }
  return {
    start,
    end,
    key: main.key,
    label: main.label,
    rule: main.rule,
    match: main.match,
    categoryId: main.categoryId,
    // Time tracked, less time distracted, over time tracked.
    focus: Math.round(((end - start - lost) / (end - start)) * 100),
    mixed,
    detours: [...detours.values()].sort((a, b) => b.ms - a.ms),
    activityId: main.rule?.id.startsWith(MARK) ? main.rule.id.slice(MARK.length) : null,
    devices: [...new Set(items.map((p) => p.device))],
    also: [...new Set(items.flatMap((p) => p.also))],
  };
}

/**
 * What takes up most of the first `span` of the stretch starting at `pieces[from]`. A gap of
 * `idle` or a cut ends it sooner. Null if nothing in it can name a stretch.
 */
function opening(
  pieces: readonly Piece[],
  from: number,
  { span, idle, cuts }: { span: number; idle: number; cuts: readonly number[] },
): string | null {
  const limit = (pieces[from] as Piece).start + span;
  const within: Piece[] = [];
  for (let i = from; i < pieces.length; i++) {
    const p = pieces[i] as Piece;
    const last = within.at(-1)?.end;
    if (p.start >= limit) break;
    if (
      last !== undefined &&
      (p.start - last >= idle || cuts.some((c) => c >= last && c <= p.start))
    )
      break;
    within.push({ ...p, end: Math.min(p.end, limit) });
  }
  return (
    timeBy(
      within.filter((p) => !p.helper),
      (p) => p.key,
    )[0]?.[0] ?? null
  );
}

const begin = (items: Piece[]): Current => ({
  items,
  key: items.find((p) => !p.helper)?.key ?? null,
  mixed: false,
});

/**
 * The live timer, replayed over a day's pieces in order. A new one is named after whatever takes
 * up most of its first `confirmMinutes` (of what there is so far, while it is younger). Leaving an activity starts a wait: coming
 * back makes it a distraction; using something else for `confirmMinutes` (screen on) ends the old stretch at
 * the moment it was left, and starts the new one from there.
 */
export function runTimer(
  pieces: readonly Piece[],
  settings: Settings,
  now: number,
  /** Moments where the user ended the timer: a stretch never runs across one. */
  cuts: readonly number[] = [],
): Timeline {
  const confirm = settings.confirmMinutes * 60_000;
  const glance = settings.returnMinutes * 60_000;
  const idle = settings.idleMinutes * 60_000;
  const segments: Segment[] = [];
  const leftovers: Timeline['leftovers'] = [];
  const shorts: Segment[] = [];
  let current: Current | null = null;
  let pending: Piece[] = [];
  /** Until then, the stretch that has just started takes every piece that ends in time. */
  let settled = 0;

  const close = (c: Current) => {
    // Nothing but interactions: there is no activity here to log.
    if (c.items.every((p) => p.aside)) return;
    const length = lengthOf(c.items);
    // One the user named or ended by hand is wanted however short it is.
    const meant =
      length >= 60_000 &&
      (c.items.some((p) => p.rule?.id.startsWith(MARK)) || cuts.includes(endOf(c.items)));
    if (length >= confirm || meant) segments.push(segment(c));
    else {
      shorts.push(segment(c));
      for (const p of c.items) leftovers.push({ at: p.start, label: p.label, ms: duration(p) });
    }
  };
  const flush = () => {
    if (current) close(current);
    if (pending.length) close({ items: pending, key: null, mixed: true });
    current = null;
    pending = [];
  };

  const decide = () => {
    if (!current || !pending.length) return;
    const from = latestRun(pending, glance);
    const run = from < 0 ? [] : pending.slice(from);
    if (run.length && usedIn(run) >= confirm) {
      const before = pending.slice(0, from);
      if (current.mixed) {
        current.items.push(...before);
        close(current);
        current = begin(run);
      } else {
        close(current);
        // What came between leaving and settling is its own stretch only if it was long.
        if (usedIn(before) >= confirm) {
          close({ items: before, key: null, mixed: true });
          current = begin(run);
        } else current = { ...begin(run), items: pending };
      }
      pending = [];
    } else if (current.mixed) {
      // Still hopping: all but the latest run belongs to the hopping.
      if (usedIn(pending) > confirm && from > 0) {
        current.items.push(...pending.slice(0, from));
        pending = run;
      }
    } else if (usedIn(pending) >= 2 * confirm) {
      close(current);
      current = { items: pending, key: null, mixed: true };
      pending = [];
    }
  };

  for (const [i, p] of pieces.entries()) {
    if (current) {
      const last = endOf(pending.length ? pending : current.items);
      if (p.start - last >= idle || cuts.some((c) => c >= last && c <= p.start)) flush();
    }
    if (!current) {
      current = {
        items: [p],
        key: opening(pieces, i, { span: confirm, idle, cuts }),
        mixed: false,
      };
      settled = p.start + confirm;
      continue;
    }
    if (p.end <= settled && !pending.length) {
      current.items.push(p);
      continue;
    }
    const same = !current.mixed && (p.key === current.key || current.key === null);
    if (p.helper || same) {
      if (!pending.length) {
        current.items.push(p);
        if (!p.helper) current.key ??= p.key;
      } else if (!p.helper && duration(p) >= glance) {
        current.items.push(...pending, p);
        pending = [];
      } else pending.push(p);
    } else pending.push(p);
    decide();
  }

  let live: Timeline['live'] = null;
  const open: Current | null = current;
  const lastSeen = open ? endOf(pending.length ? pending : open.items) : 0;
  if (
    open &&
    !open.items.every((p) => p.aside) &&
    now - lastSeen < idle &&
    !cuts.some((c) => c >= lastSeen && c <= now)
  ) {
    const next = pending.filter((p) => !p.helper).at(-1);
    // What is on screen now counts as distraction at once, not only when the timer has decided.
    const sofar = { ...open, items: [...open.items, ...pending] };
    live = { ...segment(sofar), pending: next?.label ?? null };
  } else flush();
  return { segments, live, shorts, leftovers };
}

/** A stretch the user said began earlier than the device saw. */
export interface EarlierStart {
  own: number;
  from: number;
}

/**
 * Moves those starts back. Whatever else the same device had in the time taken in gives way. The
 * time added counts as focused: nothing was seen to take from it.
 */
export function pulled(timeline: Timeline, pulls: readonly EarlierStart[]): Timeline {
  return pulls.reduce<Timeline>((t, { own, from }) => {
    const holds = (s: Segment) => s.start <= own && own < s.end;
    const target = (t.live && holds(t.live) ? t.live : null) ?? t.segments.find(holds);
    if (!target || from >= target.start) return t;
    const lost = (target.end - target.start) * (1 - target.focus / 100);
    const length = target.end - from;
    const moved = {
      ...target,
      start: from,
      focus: Math.round(((length - lost) / length) * 100),
      pulledFrom: target.pulledFrom ?? target.start,
    };
    const others = (list: Segment[]) =>
      list.flatMap((s) => {
        if (s === target) return [moved];
        if (s.end <= from || s.start >= target.end) return [s];
        return from - s.start >= 60_000 ? [{ ...s, end: from }] : [];
      });
    return {
      ...t,
      segments: others(t.segments),
      shorts: others(t.shorts),
      live: t.live === target ? { ...moved, pending: t.live.pending } : t.live,
    };
  }, timeline);
}

/** Cuts pieces at the edges of `ranges` and marks what is inside them. */
export function markAsides(
  pieces: readonly Piece[],
  ranges: readonly { start: number; end: number }[],
): Piece[] {
  return ranges.reduce<Piece[]>(
    (out, range) =>
      out.flatMap((p) => {
        const start = Math.max(p.start, range.start);
        const end = Math.min(p.end, range.end);
        if (end <= start) return [p];
        return [
          ...(p.start < start ? [{ ...p, end: start }] : []),
          { ...p, start, end, helper: true, aside: true },
          ...(end < p.end ? [{ ...p, start: end }] : []),
        ];
      }),
    [...pieces],
  );
}

/** `range` with every part in `taken` cut out, keeping what is at least `minMs` long. */
export function freeParts(
  range: { start: number; end: number },
  taken: readonly { start: number; end: number }[],
  minMs: number,
): { start: number; end: number }[] {
  let parts = [range];
  for (const t of taken) {
    parts = parts.flatMap((p) =>
      t.end <= p.start || t.start >= p.end
        ? [p]
        : [
            ...(t.start > p.start ? [{ start: p.start, end: t.start }] : []),
            ...(t.end < p.end ? [{ start: t.end, end: p.end }] : []),
          ],
    );
  }
  return parts.filter((p) => p.end - p.start >= minMs);
}
