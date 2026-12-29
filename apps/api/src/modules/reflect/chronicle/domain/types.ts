export type CategoryColor =
  'slate' | 'blue' | 'teal' | 'green' | 'amber' | 'orange' | 'rose' | 'violet';

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: CategoryColor;
  archivedAt: Date | null;
  /** Finished time entries are added to the category's journal page for their day. */
  autoJournal: boolean;
  /** Time here is rest or fun, so it is left out of focus figures. */
  leisure: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type NewCategory = Omit<Category, 'createdAt' | 'updatedAt'>;

/** A built-in way ('call', 'text', …) or the id of one the user added in Connect. */
export type Medium = string;

export type EntrySource = 'manual' | 'timer' | 'toggl' | 'auto';
export type ReviewState = 'accepted' | 'proposed' | 'rejected';

export interface TimeEntry {
  id: string;
  userId: string;
  title: string | null;
  description: string | null;
  /** 0 to 100, or `null` if it wasn't measured. */
  focus: number | null;
  start: Date;
  /** `null` while the timer is running. */
  end: Date | null;
  /** The tasks the time was spent on, sharing it. */
  taskIds: string[];
  /** The part each task gets, in the same order. `null` for equal parts. */
  taskShares: number[] | null;
  /** Used for the tasks that don't bring a category, and when there is no task. */
  categoryId: string | null;
  /** An entry with people on it is also an interaction with them. */
  personIds: string[];
  medium: Medium | null;
  /** Who reached out: 'me' for the user, and ids from `personIds`. */
  initiatedBy: string[];
  topic: string | null;
  reason: string | null;
  source: EntrySource;
  /** Reserved for imports: the record's id in the system it came from. */
  externalId: string | null;
  reviewState: ReviewState;
  createdAt: Date;
  updatedAt: Date;
}

export type NewTimeEntry = Omit<TimeEntry, 'createdAt' | 'updatedAt'>;

/** What it takes to put entries back after overlaps were resolved. */
export interface OverlapUndo {
  id: string;
  userId: string;
  /** The touched entries as they were. */
  before: NewTimeEntry[];
  /** The entries that exist because of, or were changed by, the resolution. */
  after: { id: string; updatedAt: Date }[];
  expiresAt: Date;
}
