import { useQuery } from '@tanstack/react-query';
import { useInsightsDeps } from './insights-context';

export function useDayPlan(date: string) {
  const { api } = useInsightsDeps();
  return useQuery({
    queryKey: ['insights', 'day-plan', date],
    queryFn: async () => {
      const [calendar, entries] = await Promise.all([
        api.calendar(date, date),
        api.entries(date, date),
      ]);
      return { blocks: calendar.scheduled, entries };
    },
  }).data;
}
