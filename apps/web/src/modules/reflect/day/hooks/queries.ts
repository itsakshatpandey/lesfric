import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { buildDays, rootsOf, type Names } from '../domain/insights';
import { useInsightsDeps } from './insights-context';

/** How far back patterns look. */
const DAYS = 365;

export function useToday(): string {
  return todayIn(useInsightsDeps().timezone);
}

/** Everything recorded in the last year, plus it grouped into days. */
export function useYear() {
  const { api, timezone } = useInsightsDeps();
  const today = useToday();
  return useQuery({
    queryKey: ['insights', 'year', today, timezone],
    queryFn: async () => {
      const records = await api.records(addDays(today, 1 - DAYS), today);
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

/** What was put on the calendar over the last 90 days. */
export function useRecentSchedule() {
  const { api } = useInsightsDeps();
  const today = useToday();
  return useQuery({
    queryKey: ['insights', 'schedule', today],
    queryFn: () => api.calendar(addDays(today, -90), today),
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
    onSuccess: () => client.invalidateQueries(),
  });
}

export function useLocalDate() {
  const { timezone } = useInsightsDeps();
  return (iso: string) => zonedParts(new Date(iso), timezone).date;
}
