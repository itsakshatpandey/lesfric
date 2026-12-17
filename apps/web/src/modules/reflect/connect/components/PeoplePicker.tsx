import { Check, ChevronDown, Plus, Search, UserPlus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { nameList } from '../domain/format';
import { useCreatePerson, usePeople } from '../hooks/queries';
import { Avatar, Avatars } from './Avatar';
import s from './connect.module.css';

interface Props {
  value: string[];
  onChange: (personIds: string[]) => void;
  /** Without the label, for the timer bar. */
  compact?: boolean;
  label?: string;
}

/** Picks any number of people, and creates someone who isn't in the list yet. */
export function PeoplePicker({ value, onChange, compact, label = 'With' }: Props) {
  const id = useId();
  const people = usePeople();
  const create = useCreatePerson();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  function place() {
    const box = trigger.current?.getBoundingClientRect();
    const el = panel.current;
    if (!box || !el) return;
    const below = window.innerHeight - box.bottom - 14;
    const up = below < 280 && box.top > below;
    const height = Math.min(340, up ? box.top - 14 : below);
    const width = Math.min(Math.max(box.width, 270), window.innerWidth - 16);
    el.style.width = `${String(width)}px`;
    el.style.left = `${String(Math.min(box.left, window.innerWidth - width - 8))}px`;
    el.style.maxHeight = `${String(height)}px`;
    el.style.top = up ? 'auto' : `${String(box.bottom + 6)}px`;
    el.style.bottom = up ? `${String(window.innerHeight - box.top + 6)}px` : 'auto';
  }

  function toggle(personId: string) {
    onChange(value.includes(personId) ? value.filter((v) => v !== personId) : [...value, personId]);
  }

  const all = people.data ?? [];
  const names = value.flatMap((v) => all.find((p) => p.id === v)?.name ?? []);
  const typed = query.trim();
  const needle = typed.toLowerCase();
  const shown = all.filter((p) => !needle || p.name.toLowerCase().includes(needle));
  const exact = all.some((p) => p.name.toLowerCase() === needle);

  function add() {
    if (!typed || create.isPending) return;
    create.mutate(
      { name: typed },
      {
        onSuccess: (person) => {
          onChange([...value, person.id]);
          setQuery('');
          search.current?.focus();
        },
      },
    );
  }

  return (
    <div className={compact ? `${s.field ?? ''} ${s.compact ?? ''}` : s.field}>
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={trigger}
        type="button"
        className={s.trigger}
        data-empty={names.length === 0 || undefined}
        data-testid="people-picker"
        popoverTarget={id}
        aria-haspopup="listbox"
        aria-labelledby={`${id}-label ${id}-value`}
      >
        {names.length > 0 ? <Avatars names={names} /> : <UserPlus size={17} />}
        <span id={`${id}-value`}>
          {names.length > 0 ? nameList(names) : compact ? 'People' : 'Nobody'}
        </span>
        <ChevronDown size={17} />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        className={s.picker}
        onBeforeToggle={(e) => {
          if (e.newState !== 'open') return;
          setQuery('');
          create.reset();
          place();
        }}
        onToggle={(e) => {
          if (e.newState === 'open') search.current?.focus();
        }}
      >
        <label className={s.search}>
          <Search size={16} />
          <input
            ref={search}
            value={query}
            maxLength={120}
            placeholder="Search or add a person"
            aria-label="Search or add a person"
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              // Enter picks or creates, instead of submitting the form around the picker.
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const [first] = shown;
              if (first && typed) {
                if (!value.includes(first.id)) toggle(first.id);
                setQuery('');
              } else add();
            }}
          />
        </label>
        <div className={s.choices} role="listbox" aria-multiselectable="true" aria-label="People">
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={value.includes(p.id)}
              className={s.choice}
              onClick={() => {
                toggle(p.id);
              }}
            >
              <Avatar name={p.name} size={28} />
              <span>{p.name}</span>
              {value.includes(p.id) && <Check size={16} />}
            </button>
          ))}
          {people.data && all.length === 0 && !typed && (
            <p className={s.none}>No people yet. Type a name to add someone.</p>
          )}
        </div>
        {typed && !exact && (
          <button type="button" className={s.create} disabled={create.isPending} onClick={add}>
            <Plus size={16} />
            Add “{typed}” as a new person
          </button>
        )}
        <ErrorNote error={create.error} />
      </div>
    </div>
  );
}
