export type TimeRange = 'week' | 'month' | 'year';

export interface TimePoint {
  label: string;
  minutes: number;
}

export interface TimeSlice {
  name: string;
  minutes: number;
}

/**
 * Where the time charts get their data. Chronicle will implement this once it exists;
 * until then `available` is false and the charts show an empty state.
 */
export interface TimeStatsSource {
  readonly available: boolean;
  series(goalId: string, range: TimeRange): Promise<TimePoint[]>;
  breakdown(goalId: string, range: TimeRange): Promise<TimeSlice[]>;
}

export const noTimeStats: TimeStatsSource = {
  available: false,
  series: () => Promise.resolve([]),
  breakdown: () => Promise.resolve([]),
};
