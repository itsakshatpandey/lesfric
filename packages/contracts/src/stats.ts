import { z } from 'zod';

export const StatSectionSchema = z.enum([
  'ranking',
  'connect',
  'capture',
  'chronicle',
  'commit',
  'reflect',
  // Not 'collect': ad blockers drop any address with "/stats/collect?" in it, taking it for tracking.
  'focus',
  'record',
]);
export type StatSection = z.infer<typeof StatSectionSchema>;

export const StatParamsSchema = z.object({ section: StatSectionSchema });

export const StatQuerySchema = z.strictObject({
  /** How far back to look. `week` is the Monday-to-Sunday week of `asOf`. `new` leaves out what was imported: December 2026 onwards, and feelings from the 10th. */
  range: z.enum(['new', 'all', 'year', 'quarter', 'week']).default('new'),
  /** How many days something needs behind it before it is ranked or not marked as thin. */
  min: z.coerce.number().int().min(1).max(365).default(20),
  /** After this many days a day counts half as much towards a person. 0 counts all alike. */
  fade: z.coerce.number().int().min(0).max(3650).default(90),
  /** Work everything out as it stood on this date. */
  asOf: z.iso.date().optional(),
});
export type StatQuery = z.infer<typeof StatQuerySchema>;
export type StatRange = StatQuery['range'];

export interface StatRow {
  id: string;
  label: string;
  value: string;
  note: string | null;
  /** From -1 to 1, for a bar either side of a middle. Null for a row without one. */
  score: number | null;
  /** Too little behind it to lean on. */
  thin: boolean;
  /** Set when the row is about a person, so it can open their page. */
  personId: string | null;
}

export interface StatPanel {
  id: string;
  title: string;
  hint: string;
  /** What to say when there are no rows. */
  empty: string;
  rows: StatRow[];
}

export interface StatsResponse {
  panels: StatPanel[];
}

export const GoalReportQuerySchema = z.strictObject({
  from: z.iso.date(),
  to: z.iso.date(),
  /** The period it is compared with, if there is one. */
  beforeFrom: z.iso.date().optional(),
  beforeTo: z.iso.date().optional(),
});
export type GoalReportQuery = z.infer<typeof GoalReportQuerySchema>;

/** How the goals fared in a period. Minutes are focused time: time × focus. */
export interface GoalReportResponse {
  focusedMinutes: number;
  trackedMinutes: number;
  /** Null when there is nothing to compare with. */
  previousFocusedMinutes: number | null;
  /** Of all the time tracked, the percentage that went to goals. Null with none tracked. */
  share: number | null;
  daysWorked: number;
  days: number;
  tasksDone: number;
  /** A bar a day, or a month over longer periods. */
  series: { label: string; minutes: number }[];
  panels: StatPanel[];
}
