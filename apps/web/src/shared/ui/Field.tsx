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
}

/** A dropdown drawn by us, since the list of a native <select> can't be styled. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const typed = useRef({ text: '', at: 0 });

  function items() {
    return Array.from(list.current?.querySelectorAll<HTMLButtonElement>('[role=option]') ?? []);
  }

  function place() {
    const box = trigger.current?.getBoundingClientRect();
    const el = list.current;
    if (!box || !el) return;
    const wanted = Math.min(280, options.length * 42 + 12);
    const below = window.innerHeight - box.bottom - 14;
    const up = below < wanted && box.top > below;
    const height = Math.min(wanted, up ? box.top - 14 : below);
    el.style.width = `${String(box.width)}px`;
    el.style.left = `${String(box.left)}px`;
    el.style.maxHeight = `${String(height)}px`;
    el.style.top = `${String(up ? box.top - height - 6 : box.bottom + 6)}px`;
  }

  function onKeyDown(e: KeyboardEvent) {
    const all = items();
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
          if (opened) (items()[options.findIndex((o) => o.value === value)] ?? items()[0])?.focus();
        }}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="option"
            aria-selected={o.value === value}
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
      </div>
    </div>
  );
}
