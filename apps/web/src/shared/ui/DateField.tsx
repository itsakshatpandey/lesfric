import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import s from './ui.module.css';

const PANEL_W = 328;
const PANEL_H = 392;

const pad = (n: number) => String(n).padStart(2, '0');
/** Dates travel as YYYY-MM-DD, read and written in local time so they never shift a day. */
const toIso = (d: Date) =>
  `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (v: string) => {
  const [y = 0, m = 1, d = 1] = v.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Six weeks of days, Monday first, starting from the Monday on or before the 1st. */
function gridFor(month: Date): Date[] {
  const offset = (month.getDay() + 6) % 7;
  const start = new Date(month.getFullYear(), month.getMonth(), 1 - offset);
  return Array.from(
    { length: 42 },
    (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
  );
}

const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

interface Props {
  label: string;
  /** YYYY-MM-DD, or '' for no date. */
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}

/** A date picker drawn by us: a month grid in a popover, like the other menus. */
export function DateField({ label, value, onChange, required }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const selected = value ? fromIso(value) : null;
  const today = toIso(new Date());
  const [view, setView] = useState(() => monthStart(selected ?? new Date()));
  const cells = useMemo(() => gridFor(view), [view]);
  const title = view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  function place() {
    const box = trigger.current?.getBoundingClientRect();
    const el = panel.current;
    if (!box || !el) return;
    const below = box.bottom + 8 + PANEL_H <= window.innerHeight;
    el.style.top = `${String(below ? box.bottom + 8 : Math.max(8, box.top - PANEL_H - 8))}px`;
    const width = Math.min(PANEL_W, window.innerWidth - 16);
    el.style.left = `${String(Math.max(8, Math.min(box.left, window.innerWidth - width - 8)))}px`;
  }

  function choose(next: string) {
    onChange(next);
    panel.current?.hidePopover();
    trigger.current?.focus();
  }

  return (
    <div className={s.field}>
      <span id={`${id}-label`}>{label}</span>
      <button
        ref={trigger}
        type="button"
        className={`${s.input ?? ''} ${s.select ?? ''}`}
        popoverTarget={id}
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}-value`}
      >
        <span id={`${id}-value`} className={selected ? undefined : s.placeholder}>
          {selected
            ? selected.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : 'No date'}
        </span>
        <CalendarDays size={17} />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={`${label}, choose a date`}
        className={s.calendar}
        onBeforeToggle={(e) => {
          if (e.newState !== 'open') return;
          setView(monthStart(selected ?? new Date()));
          place();
        }}
      >
        <div className={s.calHead}>
          <button
            type="button"
            className={s.calNav}
            aria-label="Previous month"
            onClick={() => {
              setView((v) => new Date(v.getFullYear(), v.getMonth() - 1, 1));
            }}
          >
            <ChevronLeft size={17} />
          </button>
          <span aria-live="polite">{title}</span>
          <button
            type="button"
            className={s.calNav}
            aria-label="Next month"
            onClick={() => {
              setView((v) => new Date(v.getFullYear(), v.getMonth() + 1, 1));
            }}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <div className={s.calWeek} aria-hidden="true">
          {weekdays.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className={s.calGrid}>
          {cells.map((d) => {
            const iso = toIso(d);
            return (
              <button
                key={iso}
                type="button"
                className={s.day}
                data-out={d.getMonth() !== view.getMonth() || undefined}
                data-today={iso === today || undefined}
                aria-pressed={iso === value}
                aria-label={d.toLocaleDateString('en-US', {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
                onClick={() => {
                  choose(iso);
                }}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
        <div className={s.calFoot}>
          {!required && (
            <button
              type="button"
              className={s.calAction}
              onClick={() => {
                choose('');
              }}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            className={`${s.calAction ?? ''} ${s.calAccent ?? ''}`}
            onClick={() => {
              choose(today);
            }}
          >
            Today
          </button>
        </div>
      </div>
    </div>
  );
}
