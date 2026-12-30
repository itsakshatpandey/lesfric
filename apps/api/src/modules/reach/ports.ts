import type { Answer, Source } from './domain/types.js';

export interface Posting {
  externalId: string;
  title: string;
  location: string;
  url: string;
  applyUrl: string;
  description: string | null;
  postedAt: Date | null;
  salaryText: string | null;
  /** Changes when the posting does. Null when the feed has nothing like it. */
  version: string | null;
  /** The feed's own remote flag. */
  remote?: boolean;
}

export interface Listing {
  postings: Posting[];
  total: number;
  /** False when a cap was hit, so a missing posting proves nothing. */
  complete: boolean;
  /** Every id the feed still has, for feeds where only new pages are read. */
  present?: string[];
}

/** Whether a page of a newest-first list is wholly older than wanted. */
export const pastSince = (page: { postedAt: Date | null }[], since: Date | undefined): boolean =>
  !!since && page.length > 0 && page.every((p) => p.postedAt !== null && p.postedAt < since);

export interface ListOptions {
  seen: SeenStore;
  /** So that pages with a telling address are read only when the title fits. */
  titleFits: (title: string) => boolean;
  /** Older postings aren't wanted, so lists that are newest first can stop there. */
  since?: Date;
}

export type Detail = Partial<Posting> & { questions?: Answer[] };

export interface JobBoard {
  list(source: Source, options?: ListOptions): Promise<Listing>;
  detail(source: Source, posting: Posting): Promise<Detail>;
}

/** Pages already read, for feeds that only list addresses. */
export interface SeenStore {
  get(source: string): Promise<Map<string, string>>;
  put(source: string, pages: { url: string; lastmod: string }[]): Promise<void>;
}

/** A posting from YC, a remote board or Adzuna, which list many companies. */
export interface BoardPosting extends Posting {
  /** When the source first saw it, for one that says so. */
  firstSeenAt?: Date;
  company: string;
  /** Countries it is open to, when the board lists them. Empty is anywhere. */
  allowed?: string[];
  yc?: { batch: string; oneLiner: string; visa: string; minExperience: string };
}

export interface Aggregator {
  /** The key its last read is remembered under. */
  name: string;
  origin:
    | 'yc'
    | 'himalayas'
    | 'remoteok'
    | 'remotive'
    | 'jobicy'
    | 'wwr'
    | 'hackernews'
    | 'adzuna'
    | 'map';
  everyHours: number;
  read(seen: SeenStore): Promise<BoardPosting[]>;
  /** The description, for boards whose list has none. */
  detail?(posting: BoardPosting): Promise<Detail>;
}

export interface Thinker {
  enabled: boolean;
  ask(input: { system: string; prompt: string; schema: object }): Promise<unknown>;
}

/** Why a call to Claude failed, as far as it can be told. */
export class ThinkerError extends Error {
  constructor(
    message: string,
    readonly kind: 'limit' | 'auth' | 'other' = 'other',
  ) {
    super(message);
  }
}

export interface PdfExporter {
  fromHtml(html: string): Promise<Uint8Array>;
}

export interface Notifier {
  send(topic: string, title: string, message: string, url?: string): Promise<void>;
}
