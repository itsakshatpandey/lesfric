import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { addDays } from '../../shared/lib/dates';
import { ErrorNote } from '../../shared/ui/ErrorNote';
import { Pills } from '../../shared/ui/Pills';
import { useStatsApi } from './context';
import { Panel } from './StatPanels';
import { sections, topics, type Topic } from './topics';
import s from './stats.module.css';

/** The patterns page narrowed to one week. Only panels with something in them are shown. */
export function WeekPatterns({ week }: { week: string }) {
  const api = useStatsApi();
  const [topic, setTopic] = useState<Topic>('overview');
  // A week has seven days at most, so two of them are already worth showing.
  const view = { range: 'week', min: 2, fade: 0, asOf: addDays(week, 6) } as const;
  const stats = useQuery({
    queryKey: ['stats', sections[topic], view],
    queryFn: () => api.section(sections[topic], view),
  });
  const panels = stats.data?.panels.filter((p) => p.rows.length > 0);
  return (
    <div className={s.wrap}>
      <Pills label="Topic" options={topics} value={topic} onChange={setTopic} small />
      <p className={s.hint}>From this week alone, so read them as notes rather than habits.</p>
      <ErrorNote error={stats.error} />
      {panels?.length === 0 && <p className={s.empty}>Nothing stood out here this week.</p>}
      <div className={s.grid}>
        {panels?.map((panel, i) => (
          <Panel key={panel.id} panel={panel} full={false} index={i} />
        ))}
      </div>
    </div>
  );
}
