import type {
  ConnectStatsResponse,
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateInteractionRequest,
  CreatePersonRequest,
  CreateThoughtRequest,
  EntryResponse,
  FeelingResponse,
  FeelingTypeResponse,
  InteractionResponse,
  Medium,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchInteractionRequest,
  PatchPersonRequest,
  PatchThoughtRequest,
  PersonResponse,
  ThoughtResponse,
} from '@lesfric/contracts';

export type Person = PersonResponse;
/** A standalone interaction, or a time entry with people on it. */
export type Interaction = InteractionResponse;
export type FeelingType = FeelingTypeResponse;
export type Feeling = FeelingResponse;
export type Thought = ThoughtResponse;
export type Stats = ConnectStatsResponse;
export type StatsRange = 'week' | 'month' | 'year';
/** What Connect needs to know about a time entry, to offer linking to it. */
export type TrackedEntry = Pick<EntryResponse, 'id' | 'title' | 'task' | 'start' | 'end'>;
export type {
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateInteractionRequest,
  CreatePersonRequest,
  CreateThoughtRequest,
  Medium,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchInteractionRequest,
  PatchPersonRequest,
  PatchThoughtRequest,
};

export interface ConnectApi {
  listPeople(): Promise<Person[]>;
  getPerson(id: string): Promise<Person>;
  createPerson(input: CreatePersonRequest): Promise<Person>;
  updatePerson(id: string, patch: PatchPersonRequest): Promise<Person>;
  deletePerson(id: string): Promise<void>;
  getTemplate(): Promise<string>;
  saveTemplate(template: string): Promise<void>;

  /** Interactions on the local dates `from`..`to`, newest first. */
  listInteractions(from: string, to: string): Promise<Interaction[]>;
  /** Every interaction with one person, newest first. */
  listInteractionsWith(personId: string): Promise<Interaction[]>;
  createInteraction(input: CreateInteractionRequest): Promise<Interaction>;
  updateInteraction(id: string, patch: PatchInteractionRequest): Promise<Interaction>;
  deleteInteraction(id: string): Promise<void>;
  /** Time entries covering any part of the local dates `from`..`to`. */
  listTrackedEntries(from: string, to: string): Promise<TrackedEntry[]>;

  getStats(range: StatsRange): Promise<Stats>;

  listFeelingTypes(): Promise<FeelingType[]>;
  createFeelingType(input: CreateFeelingTypeRequest): Promise<FeelingType>;
  updateFeelingType(id: string, patch: PatchFeelingTypeRequest): Promise<FeelingType>;
  deleteFeelingType(id: string): Promise<void>;

  listFeelings(personId: string): Promise<Feeling[]>;
  createFeeling(input: CreateFeelingRequest): Promise<Feeling>;
  updateFeeling(id: string, patch: PatchFeelingRequest): Promise<Feeling>;
  deleteFeeling(id: string): Promise<void>;

  listThoughts(personId: string): Promise<Thought[]>;
  createThought(input: CreateThoughtRequest): Promise<Thought>;
  updateThought(id: string, patch: PatchThoughtRequest): Promise<Thought>;
  deleteThought(id: string): Promise<void>;
}
