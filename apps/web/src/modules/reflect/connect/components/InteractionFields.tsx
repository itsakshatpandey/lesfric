import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Select, TextArea, TextField } from '../../../../shared/ui/Field';
import type { Medium } from '../api/connect-api';
import { initiators, mediums } from '../domain/format';
import s from './connect.module.css';

export interface InteractionDetails {
  medium: Medium | null;
  initiatedBy: 'me' | 'them' | 'both' | null;
  topic: string | null;
  reason: string | null;
}

interface Props {
  value: InteractionDetails;
  onChange: (value: InteractionDetails) => void;
}

/** How you talked, with topic and reason folded away until they're wanted. */
export function InteractionFields({ value, onChange }: Props) {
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
      <Select
        label="Initiated by"
        value={value.initiatedBy ?? ''}
        options={[{ value: '', label: 'Not set' }, ...initiators]}
        onChange={(initiatedBy) => {
          onChange({ ...value, initiatedBy: initiatedBy || null });
        }}
      />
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
