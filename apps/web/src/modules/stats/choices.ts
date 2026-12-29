import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** A choice shared by every screen and remembered on this device. */
function remembered<T extends string>(key: string, options: readonly T[], initial: T) {
  const read = () => options.find((c) => c === localStorage.getItem(key)) ?? initial;
  const set = (next: T) => {
    localStorage.setItem(key, next);
    for (const listener of listeners) listener();
  };
  return () => [useSyncExternalStore(subscribe, read), set] as const;
}

const MIN_KEY = 'lesfric.stats.minimumDays';
const readMin = () => {
  const stored = Number(localStorage.getItem(MIN_KEY));
  return Number.isInteger(stored) && stored >= 1 && stored <= 365 ? stored : 20;
};

/** The days something needs before it counts. */
export function useMinDays() {
  const value = useSyncExternalStore(subscribe, readMin);
  /** Takes what was typed; anything that isn't a number of days is ignored. */
  const set = (typed: string) => {
    const days = Math.min(365, Math.round(Number(typed)));
    if (!(days >= 1)) return;
    localStorage.setItem(MIN_KEY, String(days));
    for (const listener of listeners) listener();
  };
  return [value, set] as const;
}

export const FADE_CHOICES = ['1 month', '3 months', '6 months', 'Never'] as const;
export const FADE_DAYS: Record<(typeof FADE_CHOICES)[number], number> = {
  '1 month': 30,
  '3 months': 90,
  '6 months': 180,
  Never: 0,
};
/** How fast old days stop counting towards a person. */
export const useFade = remembered('lesfric.stats.fade', FADE_CHOICES, '3 months');

export const AS_OF_CHOICES = ['Now', '3 months ago', '6 months ago', '1 year ago'] as const;
const MONTHS_BACK: Record<(typeof AS_OF_CHOICES)[number], number> = {
  Now: 0,
  '3 months ago': 3,
  '6 months ago': 6,
  '1 year ago': 12,
};
export function asOfDate(choice: (typeof AS_OF_CHOICES)[number]): string | null {
  if (MONTHS_BACK[choice] === 0) return null;
  const date = new Date();
  date.setMonth(date.getMonth() - MONTHS_BACK[choice]);
  return date.toLocaleDateString('en-CA');
}
