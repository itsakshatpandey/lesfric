import type { ThoughtResponse } from '@lesfric/contracts';
import { useQuery } from '@tanstack/react-query';
import { shortDate } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { hoursText } from '../domain/format';
import { useInsightsDeps } from '../hooks/insights-context';

/** Time lost to each app or site in the week. */
export function Distractions({ from, to }: { from: string; to: string }) {
  const { api } = useInsightsDeps();
  const lost = useQuery({
    queryKey: ['insights', 'distractions', from, to],
    queryFn: () => api.distractions(from, to),
  });
  if (!lost.error && !lost.data?.length) return null;
  return (
    <DayCard title="Distractions">
      <ErrorNote error={lost.error} />
      <ul className={d.list}>
        {lost.data?.slice(0, 8).map((x) => (
          <li key={x.label} className={d.row}>
            <span className={d.body}>{x.label}</span>
            <span className={d.when}>{hoursText(x.minutes)}</span>
          </li>
        ))}
      </ul>
    </DayCard>
  );
}

/** What was thought in the week. The list is already limited to it. */
export function Thoughts({
  thoughts,
  day,
}: {
  thoughts: ThoughtResponse[];
  day: (iso: string) => string;
}) {
  if (thoughts.length === 0) return null;
  return (
    <DayCard title="Thoughts">
      <ul className={d.list}>
        {thoughts.map((t) => (
          <li key={t.id} className={d.row}>
            <span className={d.body}>{t.text}</span>
            <span className={d.when}>{day(t.at)}</span>
          </li>
        ))}
      </ul>
    </DayCard>
  );
}

export const dayLabel = (localDate: (iso: string) => string, today: string) => (iso: string) =>
  shortDate(localDate(iso), today);
