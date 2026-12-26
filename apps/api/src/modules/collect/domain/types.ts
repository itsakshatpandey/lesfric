export interface Event {
  ts: number;
  t: string;
  app?: string | undefined;
  name?: string | undefined;
  site?: string | undefined;
  screen?: string | undefined;
  detail?: string | undefined;
  full?: boolean | undefined;
  playing?: boolean | undefined;
  since?: number | undefined;
}

export interface Device {
  id: string;
  userId: string;
  name: string;
  platform: 'android' | 'linux';
  upTo: number;
}

/** A stretch with one thing in front, on one device. */
export interface Span {
  device: string;
  start: number;
  end: number;
  app: string;
  name: string;
  site: string;
  detail: string;
}

export interface Match {
  by: 'app' | 'site' | 'detail';
  value: string;
}

export interface Rule {
  id: string;
  match: Match;
  kind: 'activity' | 'helper' | 'ignore';
  label: string | null;
  categoryId: string | null;
  taskId: string | null;
  minMinutes: number | null;
  shortCategoryId: string | null;
}

export interface Settings {
  confirmMinutes: number;
  returnMinutes: number;
  idleMinutes: number;
}

export const DEFAULT_SETTINGS: Settings = { confirmMinutes: 5, returnMinutes: 1, idleMinutes: 5 };

/** A stretch of the merged day: at most one of these covers any moment. */
export interface Piece {
  start: number;
  end: number;
  /** What is being done. Pieces with the same key are the same activity. */
  key: string;
  label: string;
  helper: boolean;
  rule: Rule | null;
  match: Match;
  categoryId: string | null;
  device: string;
  /** What was open on other devices at the same time. */
  also: string[];
  /** Kept as an interaction only: it stays inside what surrounds it, as a distraction. */
  aside?: boolean;
}

export interface Segment {
  start: number;
  end: number;
  label: string;
  rule: Rule | null;
  match: Match;
  categoryId: string | null;
  focus: number;
  mixed: boolean;
  detours: { label: string; ms: number }[];
  devices: string[];
  also: string[];
}

export interface Decision {
  id: string;
  userId: string;
  start: Date;
  end: Date;
  status: 'approved' | 'discarded' | 'interaction';
  entryIds: string[];
}
