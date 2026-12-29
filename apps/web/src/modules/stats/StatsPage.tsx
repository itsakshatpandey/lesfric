import type { StatSection } from '@lesfric/contracts';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Pills } from '../../shared/ui/Pills';
import { StatPanels } from './StatPanels';
import s from './stats.module.css';

const topics = [
  'overview',
  'time',
  'focus',
  'feelings',
  'people',
  'ranking',
  'goals',
  'notes',
] as const;
type Topic = (typeof topics)[number];

/** Which part of the server's patterns each topic shows. */
const sections: Record<Topic, StatSection> = {
  overview: 'reflect',
  time: 'chronicle',
  focus: 'focus',
  feelings: 'capture',
  people: 'connect',
  ranking: 'ranking',
  goals: 'commit',
  notes: 'record',
};

/** Every pattern found across the app, one topic at a time. */
export function StatsPage() {
  const navigate = useNavigate();
  const { topic = 'overview' } = useParams();
  const current = topics.find((t) => t === topic);
  if (!current) return <Navigate to="/stats" replace />;
  return (
    <div className={s.page}>
      <Pills
        label="Topic"
        options={topics}
        value={current}
        onChange={(t) => void navigate(`/stats/${t}`, { replace: true })}
      />
      {current === 'ranking' && (
        <p className={s.hint}>
          Who moves your mood. Each day you saw someone, the feeling closest after is compared with
          your average over the week before. Days with several people are shared out by time
          together, and with only a few days the number stays near zero. Zero is an ordinary day
          with people, and each name says how sure it is.
        </p>
      )}
      <StatPanels section={sections[current]} full={current === 'ranking'} />
    </div>
  );
}
