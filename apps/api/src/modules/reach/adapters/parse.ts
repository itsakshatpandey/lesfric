/** Helpers for reading data of unknown shape. */
export type Raw = Record<string, unknown>;

export const obj = (v: unknown): Raw => (v && typeof v === 'object' ? (v as Raw) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);
export const str = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';

export function date(v: unknown): Date | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A list the feed promises. Missing means the page changed, never "no jobs". */
export function expectList(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`${what} has changed`);
  return v as unknown[];
}

export function parseJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`${what} has changed`);
  }
}
