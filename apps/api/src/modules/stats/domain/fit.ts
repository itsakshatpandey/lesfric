/**
 * Shares each day's change between the people seen on it. They are all fitted at once, so
 * someone who is only ever around on a good friend's days doesn't get the friend's credit, and
 * everyone is pulled towards zero until there are enough days to say otherwise.
 */

/** How hard estimates are pulled towards zero. About what predicted unseen days best. */
const PULL = 5;

export interface Observation {
  /** How much of the day each person had, by id. */
  weights: ReadonlyMap<string, number>;
  value: number;
  /** From 0 to 1: how much it counts. Older days count for less. */
  trust: number;
}

export interface Estimate {
  effect: number;
  /** How far off the effect could easily be. */
  error: number;
}

export function fitPeople(observations: readonly Observation[]): Map<string, Estimate> {
  const ids = [...new Set(observations.flatMap((o) => [...o.weights.keys()]))];
  const n = ids.length;
  if (n === 0) return new Map();
  const index = new Map(ids.map((id, i) => [id, i]));
  const total = observations.reduce((s, o) => s + o.trust, 0);
  const usual = observations.reduce((s, o) => s + o.trust * o.value, 0) / total;

  const a = ids.map((_, i) => ids.map((__, j) => (i === j ? PULL : 0)));
  const b = ids.map(() => 0);
  const rows = observations.map((o) => ({
    x: [...o.weights].map(([id, w]) => [index.get(id) as number, w] as const),
    y: o.value - usual,
    t: o.trust,
  }));
  for (const { x, y, t } of rows) {
    for (const [i, wi] of x) {
      b[i] = (b[i] as number) + t * wi * y;
      const line = a[i] as number[];
      for (const [j, wj] of x) line[j] = (line[j] as number) + t * wi * wj;
    }
  }

  const inverse = invert(a);
  const effects = inverse.map((row) => row.reduce((s, v, j) => s + v * (b[j] as number), 0));
  const spread =
    rows.reduce((s, { x, y, t }) => {
      const guess = x.reduce((sum, [i, w]) => sum + w * (effects[i] as number), 0);
      return s + t * (y - guess) ** 2;
    }, 0) / total;
  return new Map(
    ids.map((id, i) => [
      id,
      {
        effect: effects[i] as number,
        error: Math.sqrt(spread * ((inverse[i] as number[])[i] ?? 0)),
      },
    ]),
  );
}

/** Gauss-Jordan. The matrix is symmetric with a positive diagonal added, so it always inverts. */
function invert(matrix: number[][]): number[][] {
  const n = matrix.length;
  const m = matrix.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    const pivot = m[c] as number[];
    const lead = pivot[c] as number;
    for (let k = 0; k < 2 * n; k++) pivot[k] = (pivot[k] as number) / lead;
    for (let r = 0; r < n; r++) {
      const row = m[r] as number[];
      const factor = row[c] as number;
      if (r === c || factor === 0) continue;
      for (let k = 0; k < 2 * n; k++) row[k] = (row[k] as number) - factor * (pivot[k] as number);
    }
  }
  return m.map((row) => row.slice(n));
}

/** How much the estimate can be leaned on. */
export function sureness({ effect, error }: Estimate): string {
  const size = error > 0 ? Math.abs(effect) / error : 0;
  return size > 2 ? 'clear' : size > 1 ? 'leaning' : 'can’t tell yet';
}
