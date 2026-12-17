import { Heart } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { addDays, shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { FeelingDialog } from '../components/FeelingDialog';
import { MoodChart } from '../components/MoodChart';
import { Track } from '../components/Track';
import { dailyMood } from '../domain/mood';
import { useCaptureDeps } from '../hooks/capture-context';
import { useFeelings, useFeelingTypes } from '../hooks/queries';
import s from './capture-page.module.css';

const ranges = [
  { key: 'week', label: 'Week', days: 7 },
  { key: 'month', label: 'Month', days: 30 },
  { key: 'year', label: 'Year', days: 365 },
] as const;

/** The track of how the user has felt. */
export function FeelingsPage() {
  const { timezone, PeoplePicker } = useCaptureDeps();
  const [range, setRange] = useState<(typeof ranges)[number]>(ranges[1]);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const close = () => {
    setAdding(false);
  };

  const today = todayIn(timezone);
  const span = { from: addDays(today, 1 - range.days), to: today };
  const feelings = useFeelings(span);
  const types = useFeelingTypes();

  const withPeople = (record: { personIds: string[] }) =>
    personIds.length === 0 || personIds.some((id) => record.personIds.includes(id));
  const felt = (feelings.data ?? []).filter(withPeople);
  const shownFeelings = felt.filter((f) => !typeId || f.feelingTypeId === typeId);

  const tones = new Map((types.data ?? []).map((t) => [t.id, t.tone]));
  const mood = dailyMood(
    felt.flatMap((f) => {
      const tone = tones.get(f.feelingTypeId);
      return tone === undefined ? [] : [{ day: zonedParts(new Date(f.at), timezone).date, tone }];
    }),
  );
  const counts = (types.data ?? [])
    .map((type) => ({ type, count: felt.filter((f) => f.feelingTypeId === type.id).length }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
  const most = counts[0]?.count ?? 1;

  return (
    <>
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
      <ErrorNote error={feelings.error ?? types.error} />
      <div className={s.filters} role="group" aria-label="Period">
        {ranges.map((r) => (
          <button
            key={r.key}
            type="button"
            className={s.filter}
            aria-pressed={r.key === range.key}
            onClick={() => {
              setRange(r);
            }}
          >
            {r.label}
          </button>
        ))}
        <span className={s.period}>
          {shortDate(span.from, today)} – {shortDate(today, today)}
        </span>
      </div>
      <div className={s.cards}>
        <section className={`${s.panel ?? ''} rise`}>
          <h3>Mood over time</h3>
          {mood.length > 0 ? (
            <MoodChart points={mood} from={span.from} to={span.to} />
          ) : (
            <p className={s.muted}>Log a feeling and your mood shows up here.</p>
          )}
        </section>
        <section className={`${s.panel ?? ''} rise`}>
          <h3>Most felt</h3>
          {counts.length > 0 ? (
            <ul className={s.bars}>
              {counts.map(({ type, count }) => (
                <li key={type.id}>
                  <button
                    type="button"
                    aria-pressed={type.id === typeId}
                    title={type.id === typeId ? 'Show all feelings' : `Show only ${type.name}`}
                    style={
                      { '--color': type.color, '--share': String(count / most) } as CSSProperties
                    }
                    onClick={() => {
                      setTypeId(type.id === typeId ? null : type.id);
                    }}
                  >
                    <b>{type.name}</b>
                    <i />
                    <span>{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.muted}>Nothing logged in this period.</p>
          )}
        </section>
      </div>
      <section className={`${s.panel ?? ''} rise`}>
        <h3>Track</h3>
        <div className={s.person}>
          <PeoplePicker label="About" value={personIds} onChange={setPersonIds} />
        </div>
        <Track feelings={shownFeelings} thoughts={[]} empty="Nothing here for these filters." />
      </section>
      {adding && <FeelingDialog onClose={close} />}
    </>
  );
}
