import type { Uploaded } from './devices.js';

/** Raw activity is counted and kept in memory in blocks of this long, by when it happened. */
const BLOCK = 6 * 60 * 60_000;

export type Row = Uploaded & { id: string };
/** How many uploads have added to each block. A block that is missing has had none. */
export type Revisions = ReadonlyMap<number, number>;

export const blockOf = (ts: number) => Math.floor(ts / BLOCK);
export const startOfBlock = (block: number) => new Date(block * BLOCK);

/** Every block that [from, to) touches. */
export function blocksIn(from: Date, to: Date): number[] {
  const out: number[] = [];
  for (let b = blockOf(from.getTime()); b * BLOCK < to.getTime(); b++) out.push(b);
  return out;
}
