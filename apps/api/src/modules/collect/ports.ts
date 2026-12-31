import type { CreateEntryRequest, Medium } from '@lesfric/contracts';
import type { RequestContext } from '../../shared/http/request-context.js';

/** What Collect needs from Chronicle. */
export interface ChroniclePort {
  categories(ctx: RequestContext): Promise<{ id: string; name: string; leisure: boolean }[]>;
  listEntries(
    ctx: RequestContext,
    filter: { from?: Date; to?: Date },
  ): Promise<
    {
      id: string;
      label: string;
      start: Date;
      end: Date | null;
      categoryId: string | null;
      focus: number | null;
    }[]
  >;
  /** Creates an entry marked as automatic, once: the same `externalId` returns the first one. */
  importEntry(ctx: RequestContext, input: CreateEntryRequest, externalId: string): Promise<string>;
  setFocus(ctx: RequestContext, entryId: string, focus: number): Promise<void>;
  /** Cuts this entry's time out of every other entry that overlaps it. */
  takeOver(ctx: RequestContext, entryId: string): Promise<void>;
}

/** What Collect needs from Connect. */
export interface ConnectPort {
  logInteraction(
    ctx: RequestContext,
    input: {
      personIds: string[];
      start: string;
      end: string;
      summary: string | null;
      medium: Medium | null;
      timeEntryId: string | null;
    },
  ): Promise<void>;
}
