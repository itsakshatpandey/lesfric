import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { NewTimeEntry, TimeEntry } from '../domain/types.js';

export type EntryPatch = Partial<
  Pick<
    TimeEntry,
    | 'title'
    | 'description'
    | 'focus'
    | 'start'
    | 'end'
    | 'taskIds'
    | 'taskShares'
    | 'categoryId'
    | 'personIds'
    | 'medium'
    | 'initiatedBy'
    | 'topic'
    | 'reason'
  >
>;

export interface EntryRepository {
  /**
   * Milliseconds tracked per task over all time, an entry's time being shared between its
   * tasks. A running timer counts up to `now`.
   */
  msPerTask(userId: string, now: Date): Promise<Map<string, number>>;
  findById(userId: string, id: string, tx?: Tx): Promise<TimeEntry | null>;
  findByIds(userId: string, ids: string[], tx?: Tx): Promise<TimeEntry[]>;
  /** The entry that came from this record of another system, if it has been imported. */
  findByExternal(
    userId: string,
    source: TimeEntry['source'],
    externalId: string,
    tx?: Tx,
  ): Promise<TimeEntry | null>;
  findRunning(userId: string, tx?: Tx): Promise<TimeEntry | null>;
  /** Entries that cover any part of [from, to), the running one included. Newest first. */
  listOverlapping(userId: string, from: Date, to: Date | null, tx?: Tx): Promise<TimeEntry[]>;
  /** Entries on any of the tasks that cover any part of [from, to). */
  listForTasks(userId: string, taskIds: string[], from: Date, to: Date): Promise<TimeEntry[]>;
  /** Throws `ConflictError('TIMER_RUNNING')` if it would be the user's second running timer. */
  create(entry: NewTimeEntry, tx?: Tx): Promise<TimeEntry>;
  update(userId: string, id: string, patch: EntryPatch, tx?: Tx): Promise<TimeEntry | null>;
  delete(userId: string, id: string, tx?: Tx): Promise<boolean>;
  /** Unlinks a deleted task's entries, giving them its category, and its name if they had no title. */
  detachTask(
    userId: string,
    task: { id: string; name: string; categoryId: string | null },
    tx: Tx,
  ): Promise<void>;
  clearCategory(userId: string, categoryId: string, tx: Tx): Promise<void>;
  /**
   * Accepted entries, optionally only those covering part of [from, to), and optionally
   * only those with a given person (or, with `true`, with anyone).
   */
  listAccepted(
    userId: string,
    filter: { from?: Date; to?: Date; withPerson?: string | true },
  ): Promise<TimeEntry[]>;
  detachPerson(userId: string, personId: string, tx: Tx): Promise<void>;
}
