import type { RequestContext } from '../../../shared/http/request-context.js';
import type { Tx } from '../../../shared/db/unit-of-work.js';

/** What Capture needs to know about people. Implemented by Connect. */
export interface PeoplePort {
  /** Throws `NotFoundError` unless every id is one of the user's people. */
  assertExist(userId: string, personIds: readonly string[], tx?: Tx): Promise<void>;
}

/** What Capture needs to know about interactions. Implemented by Connect and Chronicle. */
export interface InteractionsPort {
  /** Throws `NotFoundError` unless every id is one of the user's interactions. */
  assertExist(ctx: RequestContext, ids: readonly string[]): Promise<void>;
}

/** What Capture needs to know about goals. Implemented by Commit. */
export interface GoalsPort {
  /** Throws `NotFoundError` unless every id is one of the user's goals. */
  assertExist(userId: string, goalIds: readonly string[]): Promise<void>;
}

/** What Capture needs to know about time entries, to fill them into journal pages. Implemented by Chronicle. */
export interface EntriesPort {
  find(
    ctx: RequestContext,
    ids: string[],
  ): Promise<
    {
      id: string;
      label: string;
      description: string | null;
      start: Date;
      end: Date | null;
      taskIds: string[];
      /** Who it was done with, by name. */
      people: string[];
    }[]
  >;
  /** Entries, running ones too, in categories that journal their entries automatically. */
  journaled(
    ctx: RequestContext,
    between: { from?: Date; to?: Date },
  ): Promise<
    {
      id: string;
      categoryId: string;
      label: string;
      description: string | null;
      start: Date;
      end: Date | null;
      taskIds: string[];
      people: string[];
    }[]
  >;
}

/** What Capture needs to know about categories. Implemented by Chronicle. */
export interface CategoriesPort {
  /** Throws `NotFoundError` unless the category is one of the user's. */
  assertExists(ctx: RequestContext, categoryId: string): Promise<void>;
}
