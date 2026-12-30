export type Sky = 'dawn' | 'day' | 'dusk' | 'night';

/** The sky over a time of day, in minutes since midnight. Each one is a landscape. */
export function skyAt(minutes: number): Sky {
  if (minutes < 300 || minutes >= 1230) return 'night';
  if (minutes < 600) return 'dawn';
  if (minutes < 1020) return 'day';
  return 'dusk';
}
