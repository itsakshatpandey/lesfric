import { Heart } from 'lucide-react';
import { useState } from 'react';
import { todayIn, zonedParts } from '../../../../shared/lib/dates';
import {
  periodSpan,
  previousSpan,
  THIS_WEEK,
  weekPeriod,
  type Period,
} from '../../../../shared/lib/period';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { PeriodPicker } from '../../../../shared/ui/PeriodPicker';
import { FeelingDialog } from '../components/FeelingDialog';
import { FeelingStats } from '../components/FeelingStats';
import { Track } from '../components/Track';
import { feelingStats } from '../domain/feeling-stats';
import { useCaptureDeps } from '../hooks/capture-context';
import { useFeelings, useFeelingTypes } from '../hooks/queries';
import s from './capture-page.module.css';

/** How the user has felt: statistics for a period, and everything logged in it. */
export function FeelingsPage({ week }: { week?: string }) {
  const { timezone, PeoplePicker, FeelingGraph } = useCaptureDeps();
  const [period, setPeriod] = useState<Period>(() =>
    week ? weekPeriod(week, todayIn(timezone)) : THIS_WEEK,
  );
  const [typeId, setTypeId] = useState<string | null>(null);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const close = () => {
    setAdding(false);
  };

  const today = todayIn(timezone);
  const span = periodSpan(period, today);
  const before = previousSpan(period, today);
  const feelings = useFeelings(span ?? {});
  // All time has nothing before it. Asking for today keeps the request small.
  const previous = useFeelings(before ?? { from: today, to: today });
  const types = useFeelingTypes();

  const withPeople = (record: { personIds: string[] }) =>
    personIds.length === 0 || personIds.some((id) => record.personIds.includes(id));
  const felt = (feelings.data ?? []).filter(withPeople);
  const shownFeelings = felt.filter((f) => !typeId || f.feelingTypeId === typeId);

  // All time starts at the first feeling.
  const first = felt.reduce((min, f) => (min === '' || f.at < min ? f.at : min), '');
  const stats = feelingStats({
    feelings: felt,
    previous: before ? (previous.data ?? []).filter(withPeople) : [],
    types: types.data ?? [],
    span: span ?? {
      from: first ? zonedParts(new Date(first), timezone).date : today,
      to: today,
    },
    timezone,
  });

  return (
    <>
      {!week && (
        <div className={`${s.head ?? ''} rise`}>
          <h1 className={s.title}>Feelings</h1>
          <div className={s.buttons}>
            <Button
              variant="primary"
              onClick={() => {
                setAdding(true);
              }}
            >
              <Heart size={16} />
              Feeling
            </Button>
          </div>
        </div>
      )}
      <ErrorNote error={feelings.error ?? previous.error ?? types.error} />
      {!week && <PeriodPicker value={period} onChange={setPeriod} today={today} />}
      <div className={s.person}>
        <PeoplePicker label="About" value={personIds} onChange={setPersonIds} />
      </div>
      {stats.total > 0 ? (
        <FeelingStats
          stats={stats}
          types={types.data ?? []}
          today={today}
          compare={before !== null}
          selected={typeId}
          onSelect={setTypeId}
        />
      ) : (
        feelings.data && <p className={s.muted}>Nothing logged in this period.</p>
      )}
      {period.unit === 'week' && span && (
        <div className={s.graph}>
          <FeelingGraph week={span.from} />
        </div>
      )}
      <section className={`${s.panel ?? ''} rise`}>
        <h3>Track</h3>
        <Track feelings={shownFeelings} thoughts={[]} empty="Nothing here for these filters." />
      </section>
      {adding && <FeelingDialog onClose={close} />}
    </>
  );
}
