import { blocksIn, blockOf, startOfBlock, type Revisions, type Row } from '../domain/blocks.js';
import type { Event } from '../domain/types.js';
import { eventId } from '../repositories/event-id.js';
import type { CollectRepository } from '../repositories/collect.repository.js';

/** About a month of days, at four blocks each. */
const MAX_BLOCKS = 120;
/** Read again after this long, in case the database was changed by something else. */
const MAX_AGE = 6 * 60 * 60_000;

interface Block {
  revision: number;
  readAt: number;
  rows: Promise<Map<string, Row>>;
}

/**
 * The raw activity read lately, so that a day isn't downloaded again each time it is worked out.
 * A block is used only while its revision is the one in the database: an upload that another
 * server took in moves that on, and the block is then read again.
 */
export class RecentEvents {
  private readonly blocks = new Map<string, Block>();

  constructor(private readonly repo: Pick<CollectRepository, 'events'>) {}

  private current(userId: string, block: number, revisions: Revisions): Block | null {
    const found = this.blocks.get(`${userId}:${String(block)}`);
    if (!found || found.revision !== (revisions.get(block) ?? 0)) return null;
    return Date.now() - found.readAt < MAX_AGE ? found : null;
  }

  /** Whether `read` would need nothing from the database. */
  holds(userId: string, from: Date, to: Date, revisions: Revisions): boolean {
    return blocksIn(from, to).every((b) => this.current(userId, b, revisions));
  }

  /** Oldest first. The revisions have to have been read before this is called. */
  async read(userId: string, from: Date, to: Date, revisions: Revisions): Promise<Row[]> {
    const wanted = blocksIn(from, to);
    const runs: number[][] = [];
    const found = new Map<number, Block>();
    for (const b of wanted) {
      const block = this.current(userId, b, revisions);
      if (block) found.set(b, block);
      else if (runs.at(-1)?.at(-1) === b - 1) runs.at(-1)?.push(b);
      else runs.push([b]);
    }
    for (const run of runs) {
      const first = run[0] as number;
      const rows = this.repo.events(userId, startOfBlock(first), startOfBlock(first + run.length));
      const split = rows.then((all) => {
        const out = new Map(run.map((b) => [b, new Map<string, Row>()]));
        for (const row of all) out.get(blockOf(row.ts))?.set(row.id, row);
        return out;
      });
      for (const b of run) {
        const key = `${userId}:${String(b)}`;
        const block: Block = {
          revision: revisions.get(b) ?? 0,
          readAt: Date.now(),
          rows: split.then((all) => all.get(b) ?? new Map<string, Row>()),
        };
        block.rows.catch(() => {
          if (this.blocks.get(key) === block) this.blocks.delete(key);
        });
        this.blocks.delete(key);
        this.blocks.set(key, block);
        found.set(b, block);
      }
    }
    // The ones used longest ago go first.
    for (const b of wanted) {
      const key = `${userId}:${String(b)}`;
      const block = this.blocks.get(key);
      if (block && this.blocks.delete(key)) this.blocks.set(key, block);
    }
    for (const key of this.blocks.keys()) {
      if (this.blocks.size <= MAX_BLOCKS) break;
      this.blocks.delete(key);
    }
    const parts = await Promise.all(wanted.map((b) => (found.get(b) as Block).rows));
    return parts
      .flatMap((rows) => [...rows.values()])
      .filter((r) => r.ts >= from.getTime() && r.ts < to.getTime())
      .sort((a, b) => a.ts - b.ts);
  }

  /** Adds rows just saved, which took the block to `revision`. */
  add(
    userId: string,
    deviceId: string,
    block: number,
    revision: number,
    events: readonly Event[],
  ): void {
    const held = this.blocks.get(`${userId}:${String(block)}`);
    // Another upload came in between: the block no longer matches, and is read again when needed.
    if (held?.revision !== revision - 1) return;
    held.revision = revision;
    held.rows = held.rows.then((rows) => {
      for (const e of events) {
        const id = eventId(userId, deviceId, e);
        if (!rows.has(id)) rows.set(id, { ...e, deviceId, id });
      }
      return rows;
    });
    held.rows.catch(() => undefined);
  }
}
