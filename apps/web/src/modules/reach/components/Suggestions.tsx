import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select } from '../../../shared/ui/Field';
import type { ReachSuggestion } from '../api/reach-api';
import { day } from '../domain/format';
import { STAGE_NAMES } from '../domain/track';
import { useSuggestions, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

function Suggestion({ item }: { item: ReachSuggestion }) {
  const [chosen, setChosen] = useState('');
  const answer = useWrite((api, accept: boolean) =>
    api.answerSuggestion(item.id, { accept, ...(chosen && { jobId: chosen }) }),
  );
  return (
    <li className={s.card}>
      <span>
        <b>{item.company}</b>
        {item.title && ` · ${item.title}`}: move to {STAGE_NAMES[item.stage]}?
      </span>
      <span className={s.quiet}>
        From the mail “{item.subject}”, {day(item.at)}
      </span>
      {item.choices.length > 0 && (
        <Select
          label="Which role?"
          value={chosen}
          options={[
            { value: '', label: 'Choose…' },
            ...item.choices.map((c) => ({ value: c.jobId, label: c.title })),
          ]}
          onChange={setChosen}
        />
      )}
      <div className={s.row}>
        <Button
          variant="primary"
          disabled={answer.isPending || (item.choices.length > 0 && !chosen)}
          onClick={() => {
            answer.mutate(true);
          }}
        >
          Accept
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            answer.mutate(false);
          }}
        >
          Dismiss
        </Button>
      </div>
      <ErrorNote error={answer.error} />
    </li>
  );
}

export function Suggestions() {
  const suggestions = useSuggestions();
  return (
    <>
      <ErrorNote error={suggestions.error} />
      {!!suggestions.data?.length && (
        <ul className={s.list} aria-label="From your mail">
          {suggestions.data.map((item) => (
            <Suggestion key={item.id} item={item} />
          ))}
        </ul>
      )}
    </>
  );
}
