import { dayOfWeek, daysBetween, eachDay, type DateString } from '../../../../shared/time/dates.js';
import type { Recurrence } from './types.js';

export function isScheduledOn(rec: Recurrence, startsOn: DateString, date: DateString): boolean {
  if (date < startsOn) return false;
  switch (rec.type) {
    case 'daily':
      return true;
    case 'weekly':
      return rec.daysOfWeek.includes(dayOfWeek(date));
    case 'interval':
      return daysBetween(startsOn, date) % rec.everyNDays === 0;
  }
}

/** Callers limit the range (the API allows at most 366 days). */
export function scheduledDates(
  rec: Recurrence,
  startsOn: DateString,
  from: DateString,
  to: DateString,
): DateString[] {
  return [...eachDay(from, to)].filter((d) => isScheduledOn(rec, startsOn, d));
}

export function missedDates(
  scheduled: readonly DateString[],
  completed: ReadonlySet<DateString>,
  today: DateString,
): DateString[] {
  return scheduled.filter((d) => d < today && !completed.has(d));
}
