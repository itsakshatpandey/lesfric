import type {
  CreateEventRequest,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateProgressRequest,
  CreateThoughtRequest,
  EventResponse,
  FeelingResponse,
  FeelingTypeResponse,
  JournalResponse,
  Moment,
  PatchEventRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchProgressRequest,
  PatchThoughtRequest,
  PlanResponse,
  DayMarkResponse,
  WriteDayMarkRequest,
  ProgressResponse,
  ThoughtResponse,
} from '@lesfric/contracts';

export type FeelingType = FeelingTypeResponse;
export type Feeling = FeelingResponse;
export type Thought = ThoughtResponse;
export type CaptureEvent = EventResponse;
export type Journal = JournalResponse;
export type Plan = PlanResponse;
export type DayMark = DayMarkResponse;
export type Progress = ProgressResponse;
export type {
  CreateEventRequest,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateProgressRequest,
  CreateThoughtRequest,
  Moment,
  PatchEventRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchProgressRequest,
  PatchThoughtRequest,
};

/** Which thoughts or feelings to list. `from` and `to` are local dates, both included. */
export interface EntryFilter {
  personId?: string;
  eventId?: string;
  linked?: 'true';
  /** Thoughts only: those marked as something to do. */
  actionable?: 'true';
  from?: string;
  to?: string;
}

export interface DayQuery {
  from?: string;
  to?: string;
  limit?: number;
  before?: string;
}

export interface EventQuery extends DayQuery {
  beforeId?: string;
}

export interface CaptureApi {
  listFeelingTypes(): Promise<FeelingType[]>;
  createFeelingType(input: CreateFeelingTypeRequest): Promise<FeelingType>;
  updateFeelingType(id: string, patch: PatchFeelingTypeRequest): Promise<FeelingType>;
  deleteFeelingType(id: string): Promise<void>;

  listFeelings(filter: EntryFilter): Promise<Feeling[]>;
  createFeeling(input: CreateFeelingRequest): Promise<Feeling>;
  updateFeeling(id: string, patch: PatchFeelingRequest): Promise<Feeling>;
  deleteFeeling(id: string): Promise<void>;

  listThoughts(filter: EntryFilter): Promise<Thought[]>;
  createThought(input: CreateThoughtRequest): Promise<Thought>;
  updateThought(id: string, patch: PatchThoughtRequest): Promise<Thought>;
  deleteThought(id: string): Promise<void>;

  /** Newest first: all of them, those of one day, or a page of older ones. */
  listEvents(query?: EventQuery): Promise<CaptureEvent[]>;
  getEvent(id: string): Promise<CaptureEvent>;
  createEvent(input: CreateEventRequest): Promise<CaptureEvent>;
  updateEvent(id: string, patch: PatchEventRequest): Promise<CaptureEvent>;
  deleteEvent(id: string): Promise<void>;

  /** A category's pages, newest first: up to `limit` stored ones from before a day. */
  listJournals(categoryId: string, limit: number, before?: string): Promise<Journal[]>;
  /** Every category's journal page for one day. */
  listJournalsOn(date: string): Promise<Journal[]>;
  writeJournal(categoryId: string, date: string, text: string): Promise<Journal>;
  deleteJournal(categoryId: string, date: string): Promise<void>;

  listDayMarks(from: string, to: string): Promise<DayMark[]>;
  writeDayMark(date: string, mark: WriteDayMarkRequest): Promise<DayMark>;
  deleteDayMark(date: string): Promise<void>;
  listPlans(query: DayQuery): Promise<Plan[]>;
  writePlan(date: string, text: string): Promise<Plan>;
  deletePlan(date: string): Promise<void>;

  listProgress(range?: { from: string; to: string }): Promise<Progress[]>;
  createProgress(input: CreateProgressRequest): Promise<Progress>;
  updateProgress(id: string, patch: PatchProgressRequest): Promise<Progress>;
  deleteProgress(id: string): Promise<void>;
}
