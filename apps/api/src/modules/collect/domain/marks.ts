import { isDistraction } from './distractions.js';
import { MARK } from './engine.js';
import type { Mark, Piece, Settings } from './types.js';

/** A mark with its end worked out, as milliseconds. */
export interface Resolved {
  mark: Mark;
  start: number;
  end: number;
}

/**
 * Gives each mark its end. An open one lasts as long as the timer that was running when it
 * started: until its devices are idle, or the next activity or stop on the same device.
 */
export function resolveMarks(
  marks: readonly Mark[],
  pieces: readonly Piece[],
  settings: Settings,
): Resolved[] {
  const idle = settings.idleMinutes * 60_000;
  return marks.flatMap((mark) => {
    const start = mark.start.getTime();
    if (mark.kind === 'stop') return [{ mark, start, end: start }];
    if (mark.end) return [{ mark, start, end: mark.end.getTime() }];
    let end = start;
    for (const p of pieces) {
      if (mark.deviceId && p.device !== mark.deviceId) continue;
      if (p.end <= start) continue;
      if (p.start - end >= idle) break;
      end = Math.max(end, p.end);
    }
    const next = marks.find(
      (m) =>
        (m.kind === 'activity' || m.kind === 'stop') &&
        m.deviceId === mark.deviceId &&
        m.start.getTime() > start,
    );
    if (next) end = Math.min(end, next.start.getTime());
    return end > start ? [{ mark, start, end }] : [];
  });
}

/**
 * The moments on a device where a stretch has to end: each activity or stop. An activity needs no
 * cut of its own at its end, which is either the next mark or the device going idle, and may
 * still be moving.
 */
export function cutsFor(marks: readonly Resolved[], device: string): number[] {
  return marks
    .filter(
      (r) => (r.mark.kind === 'activity' || r.mark.kind === 'stop') && r.mark.deviceId === device,
    )
    .map((r) => r.start);
}

/** Splits pieces at a mark's edges and changes what falls inside. */
function within(
  pieces: readonly Piece[],
  { mark, start, end }: Resolved,
  change: (p: Piece) => Piece,
): Piece[] {
  return pieces.flatMap((p) => {
    const from = Math.max(p.start, start);
    const to = Math.min(p.end, end);
    if (to <= from || (mark.deviceId && p.device !== mark.deviceId)) return [p];
    return [
      ...(p.start < from ? [{ ...p, end: from }] : []),
      change({ ...p, start: from, end: to }),
      ...(to < p.end ? [{ ...p, start: to }] : []),
    ];
  });
}

/** Stops only cut, so that a piece across one is split in two. */
function split(pieces: readonly Piece[], { mark, start }: Resolved): Piece[] {
  return pieces.flatMap((p) =>
    p.device === mark.deviceId && p.start < start && p.end > start
      ? [
          { ...p, end: start },
          { ...p, start },
        ]
      : [p],
  );
}

export function applyMarks(
  pieces: readonly Piece[],
  marks: readonly Resolved[],
  socialId: string | null,
): Piece[] {
  let out = [...pieces];
  // Choices about what counts come first, while each piece still has its own app's name.
  for (const r of marks.filter((m) => m.mark.kind === 'allow')) {
    // On whichever device it was open: the choice is about the app, and its device only says
    // when an open-ended one is over.
    out = within(out, { ...r, mark: { ...r.mark, deviceId: null } }, (p) =>
      r.mark.labels.includes(p.source ?? p.label) ? { ...p, allowed: true } : p,
    );
  }
  for (const r of marks) {
    const { mark } = r;
    if (mark.kind === 'stop') out = split(out, r);
    if (mark.kind !== 'activity') continue;
    const title = mark.title ?? 'Activity';
    out = within(out, r, (p) => {
      // Something else that pulls attention stays a distraction inside the activity.
      if (!mark.labels.includes(p.label) && isDistraction(p, socialId)) {
        return { ...p, helper: true, aside: true };
      }
      return {
        ...p,
        source: p.label,
        label: title,
        key: `${MARK}${mark.id}`,
        helper: false,
        aside: false,
        categoryId: mark.categoryId,
        rule: {
          id: `${MARK}${mark.id}`,
          match: p.match,
          kind: 'activity',
          label: title,
          categoryId: mark.categoryId,
          taskId: mark.taskId,
          minMinutes: null,
          shortCategoryId: null,
          auto: false,
        },
      };
    });
  }
  return out;
}
