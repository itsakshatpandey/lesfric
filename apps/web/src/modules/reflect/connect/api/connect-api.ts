import type {
  ConnectStatsQuery,
  ConnectStatsResponse,
  CreateInteractionRequest,
  CreatePersonRequest,
  EntryResponse,
  InteractionResponse,
  Medium,
  MediumResponse,
  PatchInteractionRequest,
  PatchPersonRequest,
  PersonResponse,
} from '@lesfric/contracts';

export type Person = PersonResponse;
/** A standalone interaction, or a time entry with people on it. */
export type Interaction = InteractionResponse;
export type Stats = ConnectStatsResponse;
export type StatsRange = ConnectStatsQuery['range'];
/** What Connect needs to know about a time entry, to offer linking to it. */
export type TrackedEntry = Pick<EntryResponse, 'id' | 'title' | 'task' | 'start' | 'end'>;
export type {
  CreateInteractionRequest,
  CreatePersonRequest,
  Medium,
  PatchInteractionRequest,
  PatchPersonRequest,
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

  /** The mediums the user added. */
  listMediums(): Promise<MediumResponse[]>;
  createMedium(name: string): Promise<MediumResponse>;
  renameMedium(id: string, name: string): Promise<MediumResponse>;

  getStats(range: StatsRange, offset: number): Promise<Stats>;
}
