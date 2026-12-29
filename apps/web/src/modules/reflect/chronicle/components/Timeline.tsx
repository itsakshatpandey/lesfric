import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { addDays, zonedInstant } from '../../../../shared/lib/dates';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Category, Entry } from '../api/chronicle-api';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import {
  clock,
  duration,
  entryLabel,
  goalNames,
  gapAt,
  inColumns,
  timeWithin,
} from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import s from './timeline.module.css';

const HOUR_PX = 60;
const SNAP_MIN = 15;
/** Very short entries are drawn this long, if there is room, so they can still be clicked. */
const MIN_BLOCK_MIN = 20;

interface Props {
  /** One date for the day view, seven for the week view. */
  dates: string[];
  today: string;
  entries: Entry[];
  categories: Category[];
  now: number;
  onCreate: (start: Date, end: Date) => void;
  onOpen: (entry: Entry) => void;
  /** Called when a column's heading is clicked. Headings only show with several dates. */
  onPickDay?: (date: string) => void;
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });

/**
 * Days as vertical timelines, side by side. Drag (or tap) empty space to log time, click a
 * block to edit it. A click or tap in a gap between two entries fills the whole gap.
 */
export function Timeline({
  dates,
  today,
  entries,
  categories,
  now,
  onCreate,
  onOpen,
  onPickDay,
}: Props) {
  const { timezone } = useChronicleDeps();
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ date: string; anchor: number; head: number } | null>(null);

  const days = dates.map((date) => {
    const start = zonedInstant(date, 0, timezone).getTime();
    const end = zonedInstant(addDays(date, 1), 0, timezone).getTime();
    const blocks = inColumns(
      entries.flatMap((entry) => {
        const from = Math.max(Date.parse(entry.start), start);
        const to = Math.min(entry.end ? Date.parse(entry.end) : now, end);
        if (to < from || (to === from && entry.end !== null)) return [];
        if (from >= end) return [];
        const top = (from - start) / 60_000;
        // Room to grow ends where the next entry starts, or the two would look like they overlap.
        const next = Math.min(
          ...entries.map((e) => Date.parse(e.start)).filter((t) => t >= to && t > from),
        );
        const drawn = Math.min(top + MIN_BLOCK_MIN, (next - start) / 60_000);
        return [{ entry, ms: to - from, start: top, end: Math.max((to - start) / 60_000, drawn) }];
      }),
    );
    return { date, start, minutes: (end - start) / 60_000, blocks };
  });
  const unsaved = useUnsaved();
  const totalMin = Math.max(...days.map((d) => d.minutes));
  const many = dates.length > 1;

  const key = dates.join();
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (scrolledFor.current === key) return;
    scrolledFor.current = key;
    const current = days.find((d) => d.date === today);
    const target = current ? (now - current.start) / 60_000 : (days[0]?.blocks[0]?.start ?? 480);
    scroller.current?.scrollTo({ top: Math.max(0, ((target - 120) / 60) * HOUR_PX) });
  });

  function minuteAt(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientY - box.top) / HOUR_PX) * 60;
    return Math.min(totalMin, Math.max(0, Math.round(raw / SNAP_MIN) * SNAP_MIN));
  }

  /** Fills the gap that was clicked, if it was one. */
  function fillGap(day: (typeof days)[number], e: { clientY: number; currentTarget: Element }) {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const gap = gapAt(
      day.blocks.map((b) => b.entry),
      day.start + (y / HOUR_PX) * 3_600_000,
      now,
    );
    if (gap) onCreate(new Date(gap.start), new Date(gap.end));
    return gap !== null;
  }

  function create(dayStart: number, from: number, to: number) {
    // A day that hasn't begun has nothing to log.
    if (dayStart >= now) return;
    let start = dayStart + from * 60_000;
    let end = dayStart + to * 60_000;
    // Time that hasn't happened yet can't be logged, so the selection is pulled back to now.
    if (end > now) {
      end = Math.floor(now / 60_000) * 60_000;
      start = Math.min(start, end - SNAP_MIN * 60_000);
    }
    onCreate(new Date(start), new Date(end));
  }

  const color = (entry: Entry) => {
    const category = categories.find((c) => c.id === entry.categoryId);
    return category ? categoryColors[category.color] : NO_CATEGORY;
  };

  return (
    <div ref={scroller} className={`${s.scroller} rise`} data-many={many || undefined}>
      {many && (
        <div className={s.heads}>
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              className={s.dayHead}
              data-today={day.date === today || undefined}
              data-testid="week-day"
              aria-label={`Open ${day.date}`}
              disabled={day.date > today}
              onClick={() => onPickDay?.(day.date)}
            >
              <span>{weekday.format(new Date(`${day.date}T00:00:00Z`))}</span>
              <b>{Number(day.date.slice(8))}</b>
              <small className="mono">
                {duration(
                  entries.reduce((sum, e) => sum + timeWithin(e, day.date, timezone, now), 0),
                )}
              </small>
            </button>
          ))}
        </div>
      )}
      <div className={s.day} style={{ height: (totalMin / 60) * HOUR_PX }}>
        {Array.from({ length: Math.round(totalMin / 60) }, (_, h) => (
          <div key={h} className={s.hour} style={{ top: h * HOUR_PX }}>
            <span>{clock(h * 60)}</span>
          </div>
        ))}
        <div className={s.columns}>
          {days.map((day) => (
            <div
              key={day.date}
              className={s.canvas}
              data-testid="timeline"
              data-date={day.date}
              onPointerDown={(e) => {
                if (e.target !== e.currentTarget || e.pointerType !== 'mouse' || e.button !== 0)
                  return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const at = minuteAt(e);
                setDrag({ date: day.date, anchor: at, head: at });
              }}
              onPointerMove={(e) => {
                if (drag) setDrag({ ...drag, head: minuteAt(e) });
              }}
              onPointerUp={(e) => {
                if (!drag) return;
                const from = Math.min(drag.anchor, drag.head);
                const to = Math.max(drag.anchor, drag.head);
                setDrag(null);
                if (to === from && fillGap(day, e)) return;
                create(day.start, from, to > from ? to : from + 30);
              }}
              onPointerCancel={() => {
                setDrag(null);
              }}
              onClick={(e) => {
                // Touch scrolls with a drag, so there a tap makes a half-hour entry instead.
                const native = e.nativeEvent as unknown as { pointerType?: string };
                if (e.target !== e.currentTarget || native.pointerType === 'mouse') return;
                if (fillGap(day, e)) return;
                const box = e.currentTarget.getBoundingClientRect();
                const from = Math.floor(((e.clientY - box.top) / HOUR_PX) * 2) * 30;
                create(day.start, from, from + 30);
              }}
            >
              {day.blocks.map(({ entry, ms, start, end, col, cols }) => (
                <button
                  key={entry.id}
                  {...unsaved(entry.id)}
                  type="button"
                  className={s.block}
                  data-running={entry.end === null || undefined}
                  data-overlaps={entry.overlaps || undefined}
                  data-short={(!many && end - start < 45) || undefined}
                  data-tiny={end - start < MIN_BLOCK_MIN || undefined}
                  data-testid="timeline-block"
                  title={many ? `${entryLabel(entry)} · ${duration(ms)}` : undefined}
                  style={
                    {
                      '--color': color(entry),
                      top: (start / 60) * HOUR_PX,
                      height:
                        ((end - start) / 60) * HOUR_PX - (end - start < MIN_BLOCK_MIN ? 1 : 3),
                      left: `${String((col / cols) * 100)}%`,
                      width: `calc(${String(100 / cols)}% - ${many ? '2px' : '4px'})`,
                    } as CSSProperties
                  }
                  onClick={() => {
                    onOpen(entry);
                  }}
                >
                  <b>{entryLabel(entry)}</b>
                  <span>
                    {duration(ms)}
                    {goalNames(entry) && ` · ${goalNames(entry)}`}
                  </span>
                </button>
              ))}
              {drag?.date === day.date && drag.head !== drag.anchor && (
                <div
                  className={s.ghost}
                  style={{
                    top: (Math.min(drag.anchor, drag.head) / 60) * HOUR_PX,
                    height: (Math.abs(drag.head - drag.anchor) / 60) * HOUR_PX,
                  }}
                >
                  {duration(Math.abs(drag.head - drag.anchor) * 60_000)}
                </div>
              )}
              {day.date === today && (
                <div className={s.now} style={{ top: ((now - day.start) / 3_600_000) * HOUR_PX }} />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
