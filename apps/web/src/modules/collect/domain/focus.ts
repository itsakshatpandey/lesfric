interface Pull {
  label: string;
  at: { start: string; end: string }[];
}

/** The focus left when only the ticked apps count. Two devices at once cost a moment once. */
export function focusWith(
  entry: { start: string; end: string; by: readonly Pull[] },
  ticked: ReadonlySet<string>,
): number {
  const spans = entry.by
    .filter((b) => ticked.has(b.label))
    .flatMap((b) => b.at.map((x) => [Date.parse(x.start), Date.parse(x.end)] as const))
    .sort((a, b) => a[0] - b[0]);
  let lost = 0;
  let upTo = -Infinity;
  for (const [start, end] of spans) {
    lost += Math.max(0, end - Math.max(start, upTo));
    upTo = Math.max(upTo, end);
  }
  const all = Date.parse(entry.end) - Date.parse(entry.start);
  return Math.round((Math.max(0, all - lost) / all) * 100);
}
