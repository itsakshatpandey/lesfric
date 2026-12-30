import type { CreateEntryRequest } from '@lesfric/contracts';
import type { Tx } from '../../../shared/db/unit-of-work.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { CategoryColor, TimeEntry } from './domain/types.js';

/** A time entry as other modules see it. */
export interface EntryInfo {
  id: string;
  /** Its title, or its task's name. */
  label: string;
  description: string | null;
  start: Date;
  end: Date | null;
  personIds: string[];
  medium: TimeEntry['medium'];
  initiatedBy: TimeEntry['initiatedBy'];
  topic: string | null;
  reason: string | null;
  /** The category that applies: the goal's when a task is linked. */
  categoryId: string | null;
  /** Every category that gets a share of the time. `categoryId` is the first. */
  categoryIds: string[];
  focus: number | null;
  taskIds: string[];
  /** The part of the time each of `taskIds` gets, adding up to 1. */
  taskWeights: number[];
}

export interface CategoryInfo {
  id: string;
  name: string;
  color: CategoryColor;
  autoJournal: boolean;
  /** Rest or fun. */
  leisure: boolean;
}

/** Chronicle's surface for other Reflect submodules. */
export interface ChronicleApi {
  /** Creates an entry marked as automatic, once: the same `externalId` returns the first one. */
  importEntry(ctx: RequestContext, input: CreateEntryRequest, externalId: string): Promise<string>;
  /** Cuts this entry's time out of every other entry that overlaps it. */
  takeOver(ctx: RequestContext, entryId: string): Promise<void>;
  /** Accepted entries covering any part of [from, to), or all of them without a range. */
  listEntries(
    ctx: RequestContext,
    filter: { from?: Date; to?: Date; withPerson?: string | true },
  ): Promise<EntryInfo[]>;
  findEntries(ctx: RequestContext, ids: string[], tx?: Tx): Promise<EntryInfo[]>;
  /** Logs a finished, titled entry and returns its id. */
  logEntry(
    ctx: RequestContext,
    input: { title: string; start: Date; end: Date },
    tx: Tx,
  ): Promise<string>;
  categories(ctx: RequestContext): Promise<CategoryInfo[]>;
  setFocus(ctx: RequestContext, entryId: string, focus: number): Promise<void>;
  /** Takes a deleted person off every entry. */
  detachPerson(userId: string, personId: string, tx: Tx): Promise<void>;
}
