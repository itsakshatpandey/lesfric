import { Check, ChevronDown, CircleAlert } from 'lucide-react';
import {
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type SyntheticEvent,
  type TextareaHTMLAttributes,
} from 'react';
import { matches } from '../lib/search';
import { SearchBox } from './SearchBox';
import s from './ui.module.css';

type Control = HTMLInputElement | HTMLTextAreaElement;

function messageFor(el: Control): string {
  const v = el.validity;
  const input = el instanceof HTMLInputElement ? el : null;
  if (v.valueMissing) return 'Please fill this in';
  if (v.typeMismatch && input?.type === 'email') return 'That doesn’t look like an email address';
  if (v.tooShort) return `Use at least ${String(el.minLength)} characters`;
  if (v.rangeUnderflow && input) return `Must be ${input.min} or more`;
  if (v.rangeOverflow && input) return `Must be ${input.max} or less`;
  if (v.stepMismatch) return 'Use a whole number';
  return el.validationMessage;
}

/** Shows validation problems under the field, in place of the browser's own tooltip. */
function useValidation() {
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  return {
    error,
    id,
    onInvalid: (e: SyntheticEvent<Control>) => {
      e.preventDefault();
      const el = e.currentTarget;
      setError(messageFor(el));
      // Suppressing the tooltip also suppresses the browser's focusing of the field.
      if (el.form?.querySelector('input:invalid, textarea:invalid') === el) el.focus();
    },
    clear: () => {
      setError(null);
    },
  };
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <span id={id} className={s.fieldError} role="alert">
      <CircleAlert size={15} />
      {message}
    </span>
  );
}

export function TextField({
  label,
  onInput,
  ...rest
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const { error, id, onInvalid, clear } = useValidation();
  return (
    <div className={s.field}>
      <label className={s.field}>
        <span>{label}</span>
        <input
          className={s.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          onInvalid={onInvalid}
          onInput={(e) => {
            clear();
            onInput?.(e);
          }}
          {...rest}
        />
      </label>
      <FieldError id={id} message={error} />
    </div>
  );
}

export function TextArea({
  label,
  onInput,
  ...rest
}: { label: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { error, id, onInvalid, clear } = useValidation();
  return (
    <div className={s.field}>
      <label className={s.field}>
        <span>{label}</span>
        <textarea
          className={s.input}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          onInvalid={onInvalid}
          onInput={(e) => {
            clear();
            onInput?.(e);
          }}
          {...rest}
        />
      </label>
      <FieldError id={id} message={error} />
    </div>
  );
}

export interface Option<T extends string> {
  value: T;
  label: string;
  /** Shown greyed out, and can't be picked. */
  disabled?: boolean;
  /** How far down a tree it sits, shown as an indent. */
  depth?: number;
}

/** A dropdown drawn by us, since the list of a native <select> can't be styled. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  searchable: wantSearch,
  create,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  /** A box that narrows the options down as you type. On by default for a long list. */
  searchable?: boolean;
  /** A last row that makes a new one. It is given what was typed in the search box. */
  create?: { label: string; onCreate: (typed: string) => void };
}) {
  const searchable = wantSearch ?? options.length > 6;
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const typed = useRef({ text: '', at: 0 });
  const [query, setQuery] = useState('');
  const shown = searchable ? options.filter((o) => matches(query, o.label)) : options;

  function items() {
    return Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role=option]') ?? []);
  }

  function place() {
    const box = trigger.current?.getBoundingClientRect();
    const el = list.current;
    if (!box || !el) return;
    const wanted = Math.min(
      searchable ? 340 : 280,
      (options.length + (create ? 1 : 0)) * 42 + (searchable ? 54 : 12),
    );
    const below = window.innerHeight - box.bottom - 14;
    const up = below < wanted && box.top > below;
    const height = Math.min(wanted, up ? box.top - 14 : below);
    // As wide as the button, unless that is too narrow to read or search in.
    const width = Math.max(box.width, searchable ? 220 : 150);
    el.style.width = `${String(width)}px`;
    el.style.left = `${String(Math.max(8, Math.min(box.left, window.innerWidth - width - 8)))}px`;
    el.style.maxHeight = `${String(height)}px`;
    // Held by the edge next to the button, so it stays put as a search shortens the list.
    el.style.top = up ? 'auto' : `${String(box.bottom + 6)}px`;
    el.style.bottom = up ? `${String(window.innerHeight - box.top + 6)}px` : 'auto';
  }

  function onKeyDown(e: KeyboardEvent) {
    const all = items();
    // In the search box every key is typing, apart from the way down into the list.
    if (e.target instanceof HTMLInputElement) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        all[0]?.focus();
      } else if (e.key === 'Enter' && query) all[0]?.click();
      return;
    }
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    if (e.key === 'ArrowDown') next = all[Math.min(all.length - 1, i + 1)];
    else if (e.key === 'ArrowUp') next = all[Math.max(0, i - 1)];
    else if (e.key === 'Home') next = all[0];
    else if (e.key === 'End') next = all.at(-1);
    else if (e.key === 'Tab') {
      list.current?.hidePopover();
      return;
    } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = e.timeStamp;
      const text = (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase();
      typed.current = { text, at: now };
      next = all[options.findIndex((o) => o.label.toLowerCase().startsWith(text))];
      if (!next) return;
    } else return;
    e.preventDefault();
    next?.focus();
  }

  const current = options.find((o) => o.value === value);
  return (
    <div className={s.field}>
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={trigger}
        id={`${id}-value`}
        type="button"
        className={`${s.input ?? ''} ${s.select ?? ''}`}
        popoverTarget={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
      >
        <span>{current?.label}</span>
        <ChevronDown size={17} />
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="listbox"
        aria-labelledby={`${id}-label`}
        className={s.options}
        onKeyDown={onKeyDown}
        onBeforeToggle={(e) => {
          if (e.newState === 'open') place();
        }}
        onToggle={(e) => {
          const opened = e.newState === 'open';
          setOpen(opened);
          if (!opened) setQuery('');
          else if (searchable) list.current?.querySelector('input')?.focus();
          else (items()[options.findIndex((o) => o.value === value)] ?? items()[0])?.focus();
        }}
      >
        {searchable && (
          <SearchBox label={`Search ${label.toLowerCase()}`} value={query} onChange={setQuery} />
        )}
        {shown.length === 0 && <span className={s.nothing}>Nothing matches</span>}
        {shown.map((o) => (
          <button
            key={o.value}
            type="button"
            role="option"
            aria-selected={o.value === value}
            disabled={o.disabled}
            style={o.depth ? { paddingLeft: 16 + o.depth * 18 } : undefined}
            tabIndex={-1}
            className={s.option}
            onClick={() => {
              onChange(o.value);
              list.current?.hidePopover();
              trigger.current?.focus();
            }}
          >
            <span>{o.label}</span>
            {o.value === value && <Check size={16} />}
          </button>
        ))}
        {create && (
          <button
            type="button"
            role="option"
            aria-selected={false}
            tabIndex={-1}
            className={s.option}
            onClick={() => {
              const typed = query.trim();
              list.current?.hidePopover();
              create.onCreate(typed);
            }}
          >
            <span>
              + {create.label}
              {query.trim() ? ` “${query.trim()}”` : '…'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
