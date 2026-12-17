import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import { ThoughtDialog } from '../components/ThoughtDialog';
import { Track } from '../components/Track';
import { useCaptureDeps } from '../hooks/capture-context';
import { useThoughts } from '../hooks/queries';
import s from './capture-page.module.css';

const ranges = [
  { key: 'week', label: 'Week', days: 7 },
  { key: 'month', label: 'Month', days: 30 },
  { key: 'year', label: 'Year', days: 365 },
] as const;

/** The track of what the user has thought. */
export function ThoughtsPage() {
  const { timezone, PeoplePicker } = useCaptureDeps();
  const [range, setRange] = useState<(typeof ranges)[number]>(ranges[1]);
  const [search, setSearch] = useState('');
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);

  const today = todayIn(timezone);
  const span = { from: addDays(today, 1 - range.days), to: today };
  const thoughts = useThoughts(span);
  const needle = search.trim().toLowerCase();
  const shown = (thoughts.data ?? []).filter(
    (t) =>
      (personIds.length === 0 || personIds.some((id) => t.personIds.includes(id))) &&
      (!needle || t.text.toLowerCase().includes(needle)),
  );

  return (
    <>
      <div className={`${s.head ?? ''} rise`}>
        <h1 className={s.title}>Thoughts</h1>
        <Button
          variant="primary"
          onClick={() => {
            setAdding(true);
          }}
        >
          <MessageSquare size={16} />
          Thought
        </Button>
      </div>
      <ErrorNote error={thoughts.error} />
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
      <section className={`${s.panel ?? ''} rise`}>
        <h3>Track</h3>
        <div className={s.pair}>
          <TextField
            label="Search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
          <PeoplePicker label="About" value={personIds} onChange={setPersonIds} />
        </div>
        <Track
          feelings={[]}
          thoughts={shown}
          empty={
            needle || personIds.length > 0
              ? 'No thoughts match these filters.'
              : 'Write a thought down and it shows up here.'
          }
        />
      </section>
      {adding && (
        <ThoughtDialog
          onClose={() => {
            setAdding(false);
          }}
        />
      )}
    </>
  );
}
