import type { QueryClient } from '@tanstack/react-query';

/**
 * Reads everything again, without holding up whoever just wrote: a button that waits for this
 * costs a second trip to the server before the screen answers.
 */
export function refresh(client: QueryClient): void {
  void client.invalidateQueries();
}

type Item = Record<string, unknown>;
/** What becomes of an object in the cache; `null` takes it out of its list. */
export type Change = (item: Item) => Item | null;

/** Takes the thing with this id away. */
export const without =
  (id: string): Change =>
  (item) =>
    item['id'] === id ? null : item;

/** Writes `fields` over the thing with this id, as far as each copy of it has them. */
export const withFields =
  (id: string, fields: object): Change =>
  (item) => {
    if (item['id'] !== id) return item;
    const known = Object.entries(fields).filter(([k, v]) => k in item && v !== undefined);
    return known.length > 0 ? { ...item, ...Object.fromEntries(known) } : item;
  };

/** `value` with every plain object in it passed through `change`; `null` drops it from a list. */
function rewrite(value: unknown, change: Change): unknown {
  if (Array.isArray(value)) {
    const next = value.flatMap((v: unknown) => {
      const out = rewrite(v, change);
      return out === null && v !== null ? [] : [out];
    });
    const same = next.length === value.length && next.every((v, i) => v === value[i]);
    return same ? value : next;
  }
  if (value === null || typeof value !== 'object') return value;
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;

  let item = value as Item;
  for (const [key, v] of Object.entries(item)) {
    const out = rewrite(v, change);
    // Only a list loses members: an object keeps what it holds until it is read again.
    if (out !== v && out !== null) item = { ...item, [key]: out };
  }
  return change(item);
}

/**
 * Shows the outcome of a write before the server has answered, in every cached copy. Call it
 * from `onMutate`, and `refresh` once settled: that also undoes it if the write failed.
 */
export async function showAhead(client: QueryClient, change: Change): Promise<void> {
  // A read already on its way would put the old state back.
  await client.cancelQueries();
  client.setQueriesData({}, (data: unknown) => {
    if (data === undefined) return undefined;
    const next = rewrite(data, change);
    return next === data ? undefined : next;
  });
}
