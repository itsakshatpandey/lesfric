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
