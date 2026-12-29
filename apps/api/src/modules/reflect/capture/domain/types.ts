export type Moment = 'start' | 'day' | 'end';

export interface FeelingType {
  id: string;
  userId: string;
  name: string;
  /** '#rrggbb' */
  color: string;
  /** From -2 (bad) to 2 (good). */
  tone: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Feeling {
  id: string;
  userId: string;
  feelingTypeId: string;
  note: string | null;
  outcome: string | null;
  at: Date;
  personIds: string[];
  moment: Moment;
  eventIds: string[];
  /** Standalone interactions, or time entries with people. */
  interactionIds: string[];
  /** Only the day and moment are known: `at` holds a stand-in time. */
  untimed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Thought {
  id: string;
  userId: string;
  text: string;
  at: Date;
  personIds: string[];
  moment: Moment;
  eventIds: string[];
  /** Standalone interactions, or time entries with people. */
  interactionIds: string[];
  actionable: boolean;
  /** When the thing to do was ticked off. */
  doneAt: Date | null;
  taskId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A notable moment. Named so it isn't confused with the event bus or DOM events. */
export interface CaptureEvent {
  id: string;
  userId: string;
  description: string;
  at: Date;
  createdAt: Date;
  updatedAt: Date;
}

/** What the user wrote under one category on one day. */
export interface Journal {
  id: string;
  userId: string;
  categoryId: string;
  date: string;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Plan {
  id: string;
  userId: string;
  date: string;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DayMark {
  userId: string;
  date: string;
  title: string | null;
  /** Out of 10. */
  rating: number | null;
  oldScale: boolean;
}

export interface Progress {
  id: string;
  userId: string;
  date: string;
  text: string;
  goalIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

type New<T> = Omit<T, 'createdAt' | 'updatedAt'>;
export type NewFeelingType = New<FeelingType>;
export type NewFeeling = New<Feeling>;
export type NewThought = New<Thought>;
export type NewCaptureEvent = New<CaptureEvent>;
export type NewProgress = New<Progress>;
