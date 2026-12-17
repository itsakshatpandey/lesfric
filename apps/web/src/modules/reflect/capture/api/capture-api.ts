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
  ProgressResponse,
  ThoughtResponse,
} from '@lesfric/contracts';

export type FeelingType = FeelingTypeResponse;
export type Feeling = FeelingResponse;
export type Thought = ThoughtResponse;
export type CaptureEvent = EventResponse;
export type Journal = JournalResponse;
export type Plan = PlanResponse;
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
  from?: string;
  to?: string;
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

  listEvents(): Promise<CaptureEvent[]>;
  getEvent(id: string): Promise<CaptureEvent>;
  createEvent(input: CreateEventRequest): Promise<CaptureEvent>;
  updateEvent(id: string, patch: PatchEventRequest): Promise<CaptureEvent>;
  deleteEvent(id: string): Promise<void>;

  listJournals(categoryId: string): Promise<Journal[]>;
  /** Every category's journal page for one day. */
  listJournalsOn(date: string): Promise<Journal[]>;
  writeJournal(categoryId: string, date: string, text: string): Promise<Journal>;
  deleteJournal(categoryId: string, date: string): Promise<void>;

  listPlans(): Promise<Plan[]>;
  writePlan(date: string, text: string): Promise<Plan>;
  deletePlan(date: string): Promise<void>;

  listProgress(): Promise<Progress[]>;
  createProgress(input: CreateProgressRequest): Promise<Progress>;
  updateProgress(id: string, patch: PatchProgressRequest): Promise<Progress>;
  deleteProgress(id: string): Promise<void>;
}
