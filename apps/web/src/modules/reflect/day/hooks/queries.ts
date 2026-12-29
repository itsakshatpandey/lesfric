import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { refresh } from '../../../../shared/lib/cache';
import { addDays, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { buildDays, rootsOf, type Names } from '../domain/insights';
import { useInsightsDeps } from './insights-context';

/** How far back patterns look. */
const DAYS = 365;
/** Earlier records were brought over from other apps to be kept, and would skew the Insights page. */
const SINCE = '2026-12-01';
/** Feelings from before this weren't logged in a way that compares. */
const FEELINGS_SINCE = '2026-12-10';

const later = (a: string, b: string) => (a > b ? a : b);

export function useToday(): string {
  return todayIn(useInsightsDeps().timezone);
}

/**
 * Everything recorded in the last year, plus it grouped into days. `sinceDecember` leaves out
 * what was imported.
 */
export function useYear({ sinceDecember = false } = {}) {
  const { api, timezone } = useInsightsDeps();
  const today = useToday();
  return useQuery({
    queryKey: ['insights', 'year', today, timezone, sinceDecember],
    queryFn: async () => {
      const year = addDays(today, 1 - DAYS);
      const all = await api.records(sinceDecember ? later(year, SINCE) : year, today);
      const records = sinceDecember
        ? {
            ...all,
            feelings: all.feelings.filter(
              (f) => zonedParts(new Date(f.at), timezone).date >= FEELINGS_SINCE,
            ),
          }
        : all;
      const roots = new Set(rootsOf(records.goals).values());
      const names: Names = {
        categories: new Map(records.categories.map((c) => [c.id, c.name])),
        goals: new Map(records.goals.filter((g) => roots.has(g.id)).map((g) => [g.id, g.name])),
        people: new Map(records.people.map((p) => [p.id, p.name])),
      };
      return { records, names, days: buildDays(records, timezone, Date.now()) };
    },
    staleTime: 60_000,
  });
}

/** What was put on the calendar over the last 90 days, from December 2026 on. */
export function useRecentSchedule() {
  const { api } = useInsightsDeps();
  const today = useToday();
  return useQuery({
    queryKey: ['insights', 'schedule', today],
    queryFn: () => api.calendar(later(addDays(today, -90), SINCE), today),
    staleTime: 60_000,
  });
}

export function useOnThisDay(date: string) {
  const { api } = useInsightsDeps();
  return useQuery({
    queryKey: ['insights', 'on-this-day', date],
    queryFn: () => api.onThisDay(date),
  });
}

export function useWorries() {
  const { api } = useInsightsDeps();
  return useQuery({ queryKey: ['insights', 'worries'], queryFn: () => api.worries() });
}

export function useSetOutcome() {
  const { api } = useInsightsDeps();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; outcome: string }) => api.setOutcome(v.id, v.outcome),
    onSuccess: () => {
      refresh(client);
    },
  });
}

export function useLocalDate() {
  const { timezone } = useInsightsDeps();
  return (iso: string) => zonedParts(new Date(iso), timezone).date;
}
