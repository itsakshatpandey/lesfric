export type TimeRange = 'week' | 'month' | 'year';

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
  load(goalId: string, range: TimeRange): Promise<GoalTimeStats>;
  /** All the time ever tracked on each task, in minutes, by task id. */
  taskTotals(): Promise<Map<string, number>>;
}

export const noTimeStats: TimeStatsSource = {
  available: false,
  load: () => Promise.resolve({ totalMinutes: 0, series: [], breakdown: [] }),
  taskTotals: () => Promise.resolve(new Map()),
};
