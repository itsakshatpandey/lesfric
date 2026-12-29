import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextField } from '../../../shared/ui/Field';
import type { ReachSettings } from '../api/reach-api';
import { useSettings, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

const TOGGLES: [keyof ReachSettings, string][] = [
  ['india', 'Search India'],
  ['yc', 'Search Y Combinator startups'],
  ['remote', 'Search remote roles'],
  ['unclearRemote', 'Keep remote roles that don’t say India is allowed'],
  ['abroad', 'Keep on-site roles outside India'],
  ['internships', 'Keep internships'],
  ['unknownPay', 'Keep roles with unknown pay'],
];

const NUMBERS: [keyof ReachSettings, string, number, number][] = [
  ['gradYear', 'Graduation year', 2024, 2035],
  ['maxYears', 'Most years of experience', 0, 10],
  ['minSalaryLakh', 'Least pay, in lakh a year', 0, 500],
  ['followUpDays', 'Follow up after (days)', 1, 60],
  ['autoResumesPerDay', 'Resumes drafted by itself a day', 0, 10],
  ['resumesPerDay', 'Resumes you can make a day', 0, 30],
  ['scoreCallsPerDay', 'Comparison calls a day', 0, 40],
];

const LISTS: [keyof ReachSettings, string][] = [
  ['cities', 'Only these cities (comma between, empty is all of India)'],
  ['extraRoles', 'Also keep titles with'],
  ['hiddenWords', 'Hide titles with'],
];

function randomTopic() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `reach-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function Form({ initial, onClose }: { initial: ReachSettings; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const [lists, setLists] = useState(() =>
    Object.fromEntries(LISTS.map(([k]) => [k, (initial[k] as string[]).join(', ')])),
  );
  const save = useWrite((api, input: ReachSettings) => api.saveSettings(input));
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    const parsed = Object.fromEntries(
      Object.entries(lists).map(([k, text]) => [
        k,
        text
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      ]),
    );
    save.mutate({ ...v, ...parsed }, { onSuccess: onClose });
  };
  return (
    <form className={s.stack} onSubmit={submit}>
      {TOGGLES.map(([key, label]) => (
        <label key={key} className={s.check}>
          <input
            type="checkbox"
            checked={v[key] as boolean}
            onChange={(e) => {
              setV({ ...v, [key]: e.target.checked });
            }}
          />
          {label}
        </label>
      ))}
      {NUMBERS.map(([key, label, min, max]) => (
        <TextField
          key={key}
          label={label}
          type="number"
          min={min}
          max={max}
          required={key !== 'minSalaryLakh'}
          value={(v[key] as number | null) ?? ''}
          onChange={(e) => {
            const text = e.target.value;
            setV({ ...v, [key]: text === '' ? null : Number(text) });
          }}
        />
      ))}
      {LISTS.map(([key, label]) => (
        <TextField
          key={key}
          label={label}
          value={lists[key] ?? ''}
          onChange={(e) => {
            setLists({ ...lists, [key]: e.target.value });
          }}
        />
      ))}
      <h3>Exchange rates, rupees for one</h3>
      {(['USD', 'EUR', 'GBP'] as const).map((currency) => (
        <TextField
          key={currency}
          label={currency}
          type="number"
          min={1}
          required
          value={v.rates[currency]}
          onChange={(e) => {
            setV({ ...v, rates: { ...v.rates, [currency]: Number(e.target.value) } });
          }}
        />
      ))}
      <TextField
        label="Phone notifications: an ntfy.sh topic (empty is off)"
        value={v.ntfyTopic}
        pattern="[A-Za-z0-9_-]{16,64}"
        onChange={(e) => {
          setV({ ...v, ntfyTopic: e.target.value });
        }}
      />
      <p className={s.quiet}>
        Anyone who knows a topic’s name can read it, so use a random one. Only job titles and
        company names are sent.{' '}
        <button
          type="button"
          className={s.link}
          onClick={() => {
            setV({ ...v, ntfyTopic: randomTopic() });
          }}
        >
          Make a random topic
        </button>
      </p>
      <ErrorNote error={save.error} />
      <DialogActions>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </DialogActions>
    </form>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = useSettings();
  return (
    <Dialog title="Reach settings" onClose={onClose}>
      <ErrorNote error={settings.error} />
      {settings.data ? <Form initial={settings.data} onClose={onClose} /> : <p>Loading…</p>}
    </Dialog>
  );
}
