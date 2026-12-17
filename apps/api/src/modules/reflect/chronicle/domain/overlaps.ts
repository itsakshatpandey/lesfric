import { overlap } from './rules.js';

type Span = { id: string; start: Date; end: Date | null };

export interface Resolution {
  /** Entries fully covered by the kept one. */
  remove: string[];
  /** Entries that lose one side. */
  trim: { id: string; start: Date; end: Date | null }[];
  /** Entries that surround the kept one: they keep the left part and a copy gets the right. */
  split: { id: string; leftEnd: Date; rightStart: Date; rightEnd: Date | null }[];
}

/** What has to happen to `others` so that none of them overlaps `kept`. */
export function resolveOverlaps(
  kept: { id: string; start: Date; end: Date },
  others: readonly Span[],
): Resolution {
  const out: Resolution = { remove: [], trim: [], split: [] };
  for (const other of others) {
    if (!overlap(kept, other)) continue;
    const startsBefore = other.start < kept.start;
    // A running entry has no end yet, so it always reaches past the kept one.
    const endsAfter = other.end === null || other.end > kept.end;
    if (startsBefore && endsAfter) {
      out.split.push({
        id: other.id,
        leftEnd: kept.start,
        rightStart: kept.end,
        rightEnd: other.end,
      });
    } else if (startsBefore) {
      out.trim.push({ id: other.id, start: other.start, end: kept.start });
    } else if (endsAfter) {
      out.trim.push({ id: other.id, start: kept.end, end: other.end });
    } else {
      out.remove.push(other.id);
    }
  }
  return out;
}
