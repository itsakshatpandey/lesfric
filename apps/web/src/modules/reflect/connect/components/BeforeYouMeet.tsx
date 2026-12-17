import { Check, Plus } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { shortDate, zonedParts } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { Interaction, Person } from '../api/connect-api';
import { useConnectDeps } from '../hooks/connect-context';
import { useUpdatePerson } from '../hooks/queries';
import s from './before.module.css';

/** What you last talked about with someone, and what you want to bring up next time. */
export function BeforeYouMeet({
  person,
  interactions,
  today,
}: {
  person: Person;
  interactions: Interaction[];
  today: string;
}) {
  const { timezone } = useConnectDeps();
  const update = useUpdatePerson();
  const [text, setText] = useState('');
  const talked = interactions.filter((i) => i.topic || i.summary).slice(0, 3);
  const save = (askNext: string[], done?: () => void) => {
    update.mutate({ id: person.id, patch: { askNext } }, { onSuccess: () => done?.() });
  };

  function add(e: SyntheticEvent) {
    e.preventDefault();
    if (!text.trim() || update.isPending) return;
    save([...person.askNext, text.trim()], () => {
      setText('');
    });
  }

  return (
    <div className={`${s.wrap ?? ''} rise`}>
      <DayCard title="Last time">
        {talked.length === 0 ? (
          <p className={d.empty}>Add a topic or summary to an interaction and it shows up here.</p>
        ) : (
          <ul className={d.list}>
            {talked.map((i) => (
              <li key={`${i.kind}-${i.id}`} className={d.row}>
                <span className={d.body}>
                  {i.topic && <b>{i.topic}</b>}
                  {i.summary && <span className={d.clamp}>{i.summary}</span>}
                </span>
                <span className={d.when}>
                  {shortDate(
                    i.start ? zonedParts(new Date(i.start), timezone).date : (i.date ?? today),
                    today,
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DayCard>
      <DayCard title="To ask next time">
        <ul className={d.list}>
          {person.askNext.map((item, index) => (
            <li key={`${String(index)}-${item}`} className={d.row} data-testid="ask-item">
              <button
                type="button"
                className={s.tick}
                aria-label={`Done: ${item}`}
                disabled={update.isPending}
                onClick={() => {
                  save(person.askNext.filter((_, i) => i !== index));
                }}
              >
                <Check size={14} strokeWidth={3} />
              </button>
              <span className={d.body}>{item}</span>
            </li>
          ))}
        </ul>
        <form className={s.add} onSubmit={add}>
          <TextField
            label="Something to bring up"
            maxLength={300}
            placeholder="How did the move go?"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
            }}
          />
          <button type="submit" className={d.add} disabled={!text.trim() || update.isPending}>
            <Plus size={14} />
            Add
          </button>
        </form>
        <ErrorNote error={update.error} />
      </DayCard>
    </div>
  );
}
