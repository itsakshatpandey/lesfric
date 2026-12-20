import { useState, type SyntheticEvent } from 'react';
import { shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea } from '../../../../shared/ui/Field';
import { useLocalDate, useOnThisDay, useSetOutcome, useToday, useWorries } from '../hooks/queries';

const spans: Record<number, string> = {
  1: 'A month ago',
  3: 'Three months ago',
  6: 'Six months ago',
  12: 'A year ago',
  24: 'Two years ago',
};

/** What was recorded on this date in earlier months and years. */
export function OnThisDay({ date }: { date: string }) {
  const found = useOnThisDay(date);
  return (
    <div data-testid="on-this-day">
      <DayCard title="On this day">
        <ErrorNote error={found.error} />
        <ul className={d.list}>
          {found.data?.map((x) => (
            <li key={x.date} className={d.row}>
              <span className={d.body}>
                <small>{spans[x.months]}</small>
                {x.lines.map((line, i) => (
                  <span key={i} className={d.clamp}>
                    {line}
                  </span>
                ))}
              </span>
            </li>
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
  const worries = useWorries();
  const save = useSetOutcome();
  const [text, setText] = useState('');
  // The one that has waited longest.
  const feeling = worries.data?.at(-1);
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
                {feeling.name} · {shortDate(localDate(feeling.at), today)}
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
