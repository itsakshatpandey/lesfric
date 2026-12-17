import { useState, type SyntheticEvent } from 'react';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import { useLocalDate, useSetOutcome, useToday, useYear } from '../hooks/queries';
import { useWeekRecords } from '../hooks/week';

const spans = [
  { months: 1, label: 'A month ago' },
  { months: 3, label: 'Three months ago' },
  { months: 6, label: 'Six months ago' },
  { months: 12, label: 'A year ago' },
  { months: 24, label: 'Two years ago' },
];

/** The same day of the month, `n` months earlier, or null where that day doesn't exist. */
function monthsBefore(date: string, n: number): string | null {
  const [y = 0, m = 1, day = 1] = date.split('-').map(Number);
  const then = new Date(Date.UTC(y, m - 1 - n, day));
  return then.getUTCDate() === day ? then.toISOString().slice(0, 10) : null;
}

function Then({ date, label }: { date: string; label: string }) {
  const data = useWeekRecords(date, date).data;
  const localDate = useLocalDate();
  if (!data) return null;
  const r = data.records;
  const lines = [
    ...r.plans.filter((p) => p.date === date).map((p) => `Plan: ${p.text}`),
    ...r.events.filter((e) => localDate(e.at) === date).map((e) => e.description),
    ...r.progress.filter((p) => p.date === date).map((p) => p.text),
    ...r.feelings.map((f) => {
      const name = r.feelingTypes.find((t) => t.id === f.feelingTypeId)?.name ?? 'Feeling';
      return f.note ? `${name}: ${f.note}` : name;
    }),
  ];
  if (lines.length === 0) return null;
  return (
    <li className={d.row}>
      <span className={d.body}>
        <small>{label}</small>
        {lines.slice(0, 4).map((line, i) => (
          <span key={i} className={d.clamp}>
            {line}
          </span>
        ))}
      </span>
    </li>
  );
}

/** What was recorded on this date in earlier months and years. Hidden if there is nothing. */
export function OnThisDay({ date }: { date: string }) {
  const days = spans.flatMap(({ months, label }) => {
    const then = monthsBefore(date, months);
    return then ? [{ date: then, label }] : [];
  });
  return (
    <div data-testid="on-this-day">
      <DayCard title="On this day">
        <ul className={d.list}>
          {days.map((x) => (
            <Then key={x.date} {...x} />
          ))}
        </ul>
      </DayCard>
    </div>
  );
}

/** Brings back one old worry that nobody has written an ending for. */
export function DidItComeTrue() {
  const today = useToday();
  const localDate = useLocalDate();
  const year = useYear();
  const save = useSetOutcome();
  const [text, setText] = useState('');
  if (!year.data) return null;
  const { feelings, feelingTypes } = year.data.records;
  const cutoff = addDays(today, -90);
  const bad = new Map(feelingTypes.filter((t) => t.tone < 0).map((t) => [t.id, t.name]));
  const waiting = feelings.filter(
    (f) => f.note && !f.outcome && bad.has(f.feelingTypeId) && localDate(f.at) <= cutoff,
  );
  const feeling = waiting.at(-1);
  if (!feeling) return null;

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    if (!feeling || !text.trim()) return;
    save.mutate(
      { id: feeling.id, outcome: text.trim() },
      {
        onSuccess: () => {
          setText('');
        },
      },
    );
  }

  return (
    <DayCard title="Did it come true?">
      <form onSubmit={submit}>
        <div className={d.list}>
          <div className={d.row}>
            <span className={d.body}>
              <small>
                {bad.get(feeling.feelingTypeId)} · {shortDate(localDate(feeling.at), today)}
              </small>
              <span className={d.clamp}>{feeling.note}</span>
            </span>
          </div>
          <TextArea
            label="How did it turn out?"
            rows={2}
            maxLength={5000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
          <ErrorNote error={save.error} />
          <div>
            <Button type="submit" variant="primary" disabled={!text.trim() || save.isPending}>
              Save
            </Button>
          </div>
        </div>
      </form>
    </DayCard>
  );
}
