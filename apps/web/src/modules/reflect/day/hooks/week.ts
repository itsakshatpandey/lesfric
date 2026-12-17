import { useQuery } from '@tanstack/react-query';
import { buildDays, rootsOf, type Names } from '../domain/insights';
import { useInsightsDeps } from './insights-context';

export function useWeekRecords(from: string, to: string) {
  const { api, timezone } = useInsightsDeps();
  return useQuery({
    queryKey: ['insights', 'week', from, timezone],
    queryFn: async () => {
      const [records, calendar] = await Promise.all([
        api.records(from, to),
        api.calendar(from, to),
      ]);
      const roots = new Set(rootsOf(records.goals).values());
      const names: Names = {
        categories: new Map(records.categories.map((c) => [c.id, c.name])),
        goals: new Map(records.goals.filter((g) => roots.has(g.id)).map((g) => [g.id, g.name])),
        people: new Map(records.people.map((p) => [p.id, p.name])),
      };
      return { records, calendar, names, days: buildDays(records, timezone, Date.now()) };
    },
  });
}
