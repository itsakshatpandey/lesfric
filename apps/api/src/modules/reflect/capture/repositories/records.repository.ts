import type { Tx } from '../../../../shared/db/unit-of-work.js';
import type { DateString } from '../../../../shared/time/dates.js';
import type {
  CaptureEvent,
  Journal,
  NewCaptureEvent,
  NewProgress,
  Plan,
  Progress,
} from '../domain/types.js';

/** Both ends included. */
export interface DateRange {
  from: DateString;
  to: DateString;
}

export interface EventRepository {
  /** Newest first. `from` is included and `to` is not. */
  list(userId: string, range?: { from: Date; to: Date }): Promise<CaptureEvent[]>;
  findById(userId: string, id: string): Promise<CaptureEvent | null>;
  countByIds(userId: string, ids: readonly string[]): Promise<number>;
  create(event: NewCaptureEvent): Promise<CaptureEvent>;
  update(
    userId: string,
    id: string,
    patch: Partial<Pick<CaptureEvent, 'description' | 'at'>>,
  ): Promise<CaptureEvent | null>;
  delete(userId: string, id: string, tx: Tx): Promise<boolean>;
}

export interface JournalRepository {
  /** Newest day first. */
  list(userId: string, filter: { categoryId?: string; range?: DateRange }): Promise<Journal[]>;
  /** Writes the page for that category and day, creating it with `id` if there is none. */
  put(page: Pick<Journal, 'id' | 'userId' | 'categoryId' | 'date' | 'text'>): Promise<Journal>;
  /** Adds a paragraph after what the page already says, creating the page if there is none. */
  append(
    page: Pick<Journal, 'id' | 'userId' | 'categoryId' | 'date'>,
    paragraph: string,
    tx: Tx,
  ): Promise<void>;
  delete(userId: string, categoryId: string, date: DateString): Promise<boolean>;
  existsInCategory(userId: string, categoryId: string, tx: Tx): Promise<boolean>;
}

export interface PlanRepository {
  /** Newest day first. */
  list(userId: string, range?: DateRange): Promise<Plan[]>;
  put(plan: Pick<Plan, 'id' | 'userId' | 'date' | 'text'>): Promise<Plan>;
  delete(userId: string, date: DateString): Promise<boolean>;
}

export interface ProgressRepository {
  /** Newest day first. */
  list(userId: string, filter: { goalId?: string; range?: DateRange }): Promise<Progress[]>;
  create(note: NewProgress): Promise<Progress>;
  update(
    userId: string,
    id: string,
    patch: Partial<Pick<Progress, 'date' | 'text' | 'goalIds'>>,
  ): Promise<Progress | null>;
  delete(userId: string, id: string): Promise<boolean>;
  detachGoals(userId: string, goalIds: readonly string[], tx: Tx): Promise<void>;
}
