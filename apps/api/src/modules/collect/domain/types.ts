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
  auto: boolean;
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
  /** Chosen not to count as distraction. */
  allowed?: boolean;
  /** The app or site, where an activity the user named has taken over `label`. */
  source?: string;
}

export interface Segment {
  start: number;
  end: number;
  /** The key of its main activity. */
  key: string;
  label: string;
  rule: Rule | null;
  match: Match;
  categoryId: string | null;
  focus: number;
  mixed: boolean;
  detours: { label: string; ms: number; counted: boolean }[];
  devices: string[];
  also: string[];
  /** The mark that says what this is, if the user did. */
  activityId: string | null;
  /** The start the device saw, if the user moved it back. */
  pulledFrom?: number;
}

/**
 * Something the user said about a stretch of a device's use: what it was (`activity`), that the
 * timer ended there (`stop`), or which apps don't count as distraction in it (`allow`).
 */
export interface Mark {
  id: string;
  userId: string;
  /** `pull`: the stretch seen beginning at `start` began at `end`. */
  kind: 'activity' | 'stop' | 'allow' | 'pull';
  /** Null: every device. */
  deviceId: string | null;
  start: Date;
  /** Null: until the timer running then ends. */
  end: Date | null;
  title: string | null;
  categoryId: string | null;
  taskId: string | null;
  labels: string[];
}

export interface Decision {
  id: string;
  userId: string;
  start: Date;
  end: Date;
  status: 'approved' | 'discarded' | 'interaction';
  entryIds: string[];
  deviceId?: string | null;
}
