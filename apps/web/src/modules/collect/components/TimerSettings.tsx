import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextField } from '../../../shared/ui/Field';
import type { Settings } from '../api/collect-api';
import { useCollectDeps } from '../hooks/collect-context';
import { useSettings, useWrite } from '../hooks/queries';
import s from './collect.module.css';

function Form({ initial }: { initial: Settings }) {
  const { api } = useCollectDeps();
  const [values, setValues] = useState(initial);
  const save = useWrite(() => api.saveSettings(values));
  const field = (name: keyof Settings, label: string, step: number) => (
    <TextField
      label={label}
      type="number"
      required
      min={name === 'returnMinutes' ? 0.25 : 1}
      step={step}
      value={String(values[name])}
      onChange={(e) => {
        setValues({ ...values, [name]: Number(e.target.value) });
      }}
    />
  );
  return (
    <form
      className={`${s.card ?? ''} ${s.form ?? ''}`}
      onSubmit={(e: SyntheticEvent) => {
        e.preventDefault();
        save.mutate(undefined);
      }}
    >
      {field('confirmMinutes', 'Minutes on something else before the timer switches', 1)}
      {field('returnMinutes', 'Minutes back that count as having returned', 0.25)}
      {field('idleMinutes', 'Minutes away from all devices that end an entry', 1)}
      <ErrorNote error={save.error} />
      <Button type="submit" variant="primary" disabled={save.isPending}>
        Save
      </Button>
    </form>
  );
}

export function TimerSettings() {
  const settings = useSettings();
  return (
    <>
      <ErrorNote error={settings.error} />
      {settings.data && <Form initial={settings.data} />}
    </>
  );
}
