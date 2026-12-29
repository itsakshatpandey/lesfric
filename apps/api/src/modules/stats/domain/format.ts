export interface StatRow {
  id: string;
  label: string;
  value: string;
  note: string | null;
  score: number | null;
  thin: boolean;
  personId: string | null;
}

export interface StatPanel {
  id: string;
  title: string;
  hint: string;
  empty: string;
  rows: StatRow[];
}

export const mean = (xs: readonly number[]) =>
  xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length;

export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

export function median(xs: readonly number[]): number {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function signed(x: number): string {
  const text = Math.abs(x).toFixed(1);
  if (text === '0.0') return text;
  return x > 0 ? `+${text}` : `−${text}`;
}

export function hours(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${String(minutes)}m`;
  const h = Math.floor(minutes / 60);
  return h >= 10 ? `${String(h)}h` : `${String(h)}h ${String(minutes % 60)}m`;
}

export const percent = (x: number) => `${String(Math.round(x * 100))}%`;
export const count = (n: number, one: string, many = `${one}s`) =>
  `${String(n)} ${n === 1 ? one : many}`;

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const monthName = (ym: string) =>
  `${months[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`;
export const dateName = (d: string) => `${String(Number(d.slice(8, 10)))} ${monthName(d)}`;

const clamp = (x: number) => Math.max(-1, Math.min(1, x));

export function row(
  id: string,
  label: string,
  value: string,
  extra: Partial<Omit<StatRow, 'id' | 'label' | 'value'>> = {},
): StatRow {
  return { id, label, value, note: null, score: null, thin: false, personId: null, ...extra };
}

/** A row about a change in mood: the bar is full at three points either way. */
export function changeRow(
  enough: number,
  id: string,
  label: string,
  changes: readonly number[],
  note?: string,
  extra: Partial<StatRow> = {},
): StatRow {
  const change = mean(changes) ?? 0;
  return row(id, label, signed(change), {
    note: [`${count(changes.length, 'day')} compared`, note].filter(Boolean).join(' · '),
    score: clamp(change / 3),
    thin: changes.length < enough,
    ...extra,
  });
}

export const panel = (
  id: string,
  title: string,
  hint: string,
  rows: StatRow[],
  empty = 'Nothing to show here yet.',
): StatPanel => ({ id, title, hint, rows, empty });

/** The ones with enough behind them first, each group from best to worst. */
export function byEvidence<T extends { changes: number[] }>(enough: number, list: T[]): T[] {
  return [...list].sort((a, b) => {
    const thin = Number(a.changes.length < enough) - Number(b.changes.length < enough);
    return thin || (mean(b.changes) ?? 0) - (mean(a.changes) ?? 0);
  });
}
