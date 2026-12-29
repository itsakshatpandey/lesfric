import type { GoalNotesResponse } from '@lesfric/contracts';

export type TimeRange = 'week' | 'month' | 'year' | 'all';

export interface TimePoint {
  label: string;
  minutes: number;
  focus?: number | null;
}

export interface TimeSlice {
  id: string;
  name: string;
  minutes: number;
}

/** Something written on time spent on a task. */
export type TimeNote = GoalNotesResponse[number];

export interface GoalTimeStats {
  totalMinutes: number;
  series: TimePoint[];
  breakdown: TimeSlice[];
  /** Over the time whose focus was measured. */
  focus?: number | null;
  distractedMinutes?: number;
}

/** Where the time charts get their data. Chronicle provides the implementation. */
export interface TimeStatsSource {
  readonly available: boolean;
  load(goalId: string, range: TimeRange, offset: number): Promise<GoalTimeStats>;
  /** All the time ever tracked on each task, in minutes, by task id. */
  taskTotals(): Promise<Map<string, number>>;
  /** What was written on time spent on the goal's tasks, sub-goals included. Newest first. */
  notes(goalId: string): Promise<TimeNote[]>;
}

export const noTimeStats: TimeStatsSource = {
  available: false,
  load: () => Promise.resolve({ totalMinutes: 0, series: [], breakdown: [] }),
  taskTotals: () => Promise.resolve(new Map()),
  notes: () => Promise.resolve([]),
};
