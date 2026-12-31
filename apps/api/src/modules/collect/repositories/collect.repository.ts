import type { CollectDayResponse, CollectTrack } from '@lesfric/contracts';
import type { Revisions, Row } from '../domain/blocks.js';
import type { DistractionLog } from '../domain/distractions.js';
import type { Decision, Device, Event, Mark, Rule, Settings } from '../domain/types.js';

/** A day as it was last worked out, and fingerprints of what from. */
export interface SavedDay {
  /** Of what the user has said and logged. */
  said: string;
  /** Of what the devices have sent, and the time. */
  heard: string;
  at: number;
  day: CollectDayResponse;
}

export interface CollectRepository {
  /** Sending the same rows again changes nothing. */
  addEvents(userId: string, deviceId: string, events: readonly Event[]): Promise<void>;
  /** Oldest first. */
  events(userId: string, from: Date, to: Date): Promise<Row[]>;
  /** How often each block has been added to. */
  revisions(userId: string, blocks: readonly number[]): Promise<Revisions>;
  /** Counts an addition to a block, after its rows are saved. Returns the new count. */
  revise(userId: string, block: number): Promise<number>;
  /** `upTo` only ever moves forward. */
  saveDevice(device: Device): Promise<void>;
  devices(userId: string): Promise<Device[]>;

  rules(userId: string): Promise<Rule[]>;
  /** Replaces the rule that has the same match, if there is one. */
  saveRule(userId: string, rule: Rule): Promise<Rule>;
  deleteRule(userId: string, id: string): Promise<boolean>;
  /** Whether any rule approves drafts by itself. */
  hasAutoRule(userId: string): Promise<boolean>;

  decisions(userId: string, from: Date, to: Date): Promise<Decision[]>;
  addDecision(decision: Decision): Promise<void>;
  /** Only a discarded one can be taken back: an approved one has made an entry. */
  deleteDiscarded(userId: string, id: string): Promise<boolean>;

  /** Marks that start before `to` and, if they have an end, reach past `from`. Oldest first. */
  marks(userId: string, from: Date, to: Date): Promise<Mark[]>;
  /** Replaces the one of the same kind, device and start. */
  saveMark(mark: Mark): Promise<void>;
  deleteMark(userId: string, id: string): Promise<boolean>;
  deleteMarks(userId: string, match: Pick<Mark, 'kind' | 'deviceId' | 'start'>): Promise<void>;

  tracks(userId: string, date: string): Promise<CollectTrack[]>;
  saveTrack(userId: string, date: string, track: CollectTrack): Promise<void>;

  /** Oldest first, both dates included. */
  distractions(
    userId: string,
    from: string,
    to: string,
  ): Promise<(DistractionLog & { print?: string | undefined })[]>;
  /** The same days without their visits. */
  distractionDates(
    userId: string,
    from: string,
    to: string,
  ): Promise<{ date: string; savedOn: string }[]>;
  /** `print` is the fingerprint of what it was worked out from. */
  saveDistractions(
    userId: string,
    savedOn: string,
    log: DistractionLog,
    print: string,
  ): Promise<void>;

  savedDay(userId: string, date: string): Promise<SavedDay | null>;
  saveDay(userId: string, date: string, saved: SavedDay): Promise<void>;

  settings(userId: string): Promise<(Settings & { seeded: boolean }) | null>;
  saveSettings(userId: string, settings: Settings, seeded: boolean): Promise<void>;
}
