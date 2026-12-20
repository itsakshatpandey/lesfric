import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Select, TextArea, TextField } from '../../../../shared/ui/Field';
import type { Medium } from '../api/connect-api';
import { mediums } from '../domain/format';
import { usePeople } from '../hooks/queries';
import s from './connect.module.css';

export interface InteractionDetails {
  medium: Medium | null;
  /** 'me' and ids of people in the interaction. */
  initiatedBy: string[];
  topic: string | null;
  reason: string | null;
}

interface Props {
  /** Who is in the interaction: the ones who can have started it, besides the user. */
  personIds: string[];
  value: InteractionDetails;
  onChange: (value: InteractionDetails) => void;
}

/** How you talked, with topic and reason folded away until they're wanted. */
export function InteractionFields({ personIds, value, onChange }: Props) {
  const people = usePeople();
  const starters = [
    { id: 'me', name: 'Me' },
    ...personIds.flatMap((id) => people.data?.find((p) => p.id === id) ?? []),
  ];
  const [open, setOpen] = useState(Boolean(value.topic ?? value.reason));
  return (
    <>
      <Select
        label="Medium"
        value={value.medium ?? ''}
        options={[{ value: '', label: 'Not set' }, ...mediums]}
        onChange={(medium) => {
          onChange({ ...value, medium: medium || null });
        }}
      />
      <div className={s.group}>
        <span>Initiated by</span>
        <div className={s.options} role="group" aria-label="Initiated by">
          {starters.map(({ id, name }) => {
            const on = value.initiatedBy.includes(id);
            return (
              <button
                key={id}
                type="button"
                className={s.option}
                aria-pressed={on}
                onClick={() => {
                  onChange({
                    ...value,
                    initiatedBy: on
                      ? value.initiatedBy.filter((other) => other !== id)
                      : [...value.initiatedBy, id],
                  });
                }}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>
      <button
        type="button"
        className={s.more}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        Topic and reason
      </button>
      {open && (
        <>
          <TextField
            label="Topic"
            maxLength={300}
            placeholder="What was it about?"
            value={value.topic ?? ''}
            onChange={(e) => {
              onChange({ ...value, topic: e.target.value || null });
            }}
          />
          <TextArea
            label="Reason"
            maxLength={1000}
            placeholder="Why did you meet or talk?"
            value={value.reason ?? ''}
            onChange={(e) => {
              onChange({ ...value, reason: e.target.value || null });
            }}
          />
        </>
      )}
    </>
  );
}
