export const MAX_ENTRY_MS = 24 * 60 * 60_000;
/** Allows for a client clock that is slightly ahead of the server's. */
export const FUTURE_TOLERANCE_MS = 60_000;

export type TimeProblem = 'END_BEFORE_START' | 'END_IN_FUTURE' | 'TOO_LONG' | 'START_IN_FUTURE';

export function checkTimes(start: Date, end: Date | null, now: Date): TimeProblem | null {
  const latest = now.getTime() + FUTURE_TOLERANCE_MS;
  if (end === null) return start.getTime() > latest ? 'START_IN_FUTURE' : null;
  if (end <= start) return 'END_BEFORE_START';
  if (end.getTime() > latest) return 'END_IN_FUTURE';
  if (end.getTime() - start.getTime() > MAX_ENTRY_MS) return 'TOO_LONG';
  return null;
}

type Span = { id: string; start: Date; end: Date | null };

const endMs = (e: Span) => e.end?.getTime() ?? Infinity;

/** Two entries that merely touch (one ends as the other starts) don't overlap. */
export function overlap(a: Span, b: Span): boolean {
  return a.id !== b.id && a.start.getTime() < endMs(b) && b.start.getTime() < endMs(a);
}

/** The ids of the entries that overlap at least one other entry in the list. */
export function overlappingIds(entries: readonly Span[]): Set<string> {
  const sorted = [...entries].sort((a, b) => a.start.getTime() - b.start.getTime());
  const out = new Set<string>();
  let furthest: Span | null = null;
  for (const entry of sorted) {
    if (furthest && overlap(furthest, entry)) {
      out.add(furthest.id);
      out.add(entry.id);
    }
    if (!furthest || endMs(entry) > endMs(furthest)) furthest = entry;
  }
  return out;
}
