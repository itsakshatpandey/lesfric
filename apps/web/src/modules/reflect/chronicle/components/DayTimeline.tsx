import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { addDays, zonedInstant } from '../../../../shared/lib/dates';
import type { Category, Entry } from '../api/chronicle-api';
import { categoryColors, NO_CATEGORY } from '../domain/colors';
import { clock, duration, entryLabel, inColumns } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import s from './timeline.module.css';

const HOUR_PX = 60;
const SNAP_MIN = 15;

interface Props {
  date: string;
  today: string;
  entries: Entry[];
  categories: Category[];
  now: number;
  onCreate: (start: Date, end: Date) => void;
  onOpen: (entry: Entry) => void;
}

/** One day as a vertical timeline. Drag (or tap) empty space to log time, click a block to edit. */
export function DayTimeline({ date, today, entries, categories, now, onCreate, onOpen }: Props) {
  const { timezone } = useChronicleDeps();
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ anchor: number; head: number } | null>(null);

  const dayStart = zonedInstant(date, 0, timezone).getTime();
  const dayEnd = zonedInstant(addDays(date, 1), 0, timezone).getTime();
  const totalMin = (dayEnd - dayStart) / 60_000;

  const blocks = inColumns(
    entries.flatMap((entry) => {
      const from = Math.max(Date.parse(entry.start), dayStart);
      const to = Math.min(entry.end ? Date.parse(entry.end) : now, dayEnd);
      if (to < from || (to === from && entry.end !== null)) return [];
      const start = (from - dayStart) / 60_000;
      // Very short entries still get a block that can be clicked.
      return [{ entry, ms: to - from, start, end: Math.max((to - dayStart) / 60_000, start + 20) }];
    }),
  );
  const first = blocks[0]?.start;
  const nowMin = date === today ? (now - dayStart) / 60_000 : null;

  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (scrolledFor.current === date) return;
    scrolledFor.current = date;
    const target = nowMin ?? first ?? 8 * 60;
    scroller.current?.scrollTo({ top: Math.max(0, ((target - 120) / 60) * HOUR_PX) });
  });

  function minuteAt(e: PointerEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientY - box.top) / HOUR_PX) * 60;
    return Math.min(totalMin, Math.max(0, Math.round(raw / SNAP_MIN) * SNAP_MIN));
  }

  function create(from: number, to: number) {
    let start = dayStart + from * 60_000;
    let end = dayStart + to * 60_000;
    // Time that hasn't happened yet can't be logged, so the selection is pulled back to now.
    if (end > now) {
      end = Math.floor(now / 60_000) * 60_000;
      start = Math.min(start, end - SNAP_MIN * 60_000);
    }
    onCreate(new Date(start), new Date(end));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget || e.pointerType !== 'mouse' || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = minuteAt(e);
    setDrag({ anchor: at, head: at });
  }

  const color = (entry: Entry) => {
    const category = categories.find((c) => c.id === entry.categoryId);
    return category ? categoryColors[category.color] : NO_CATEGORY;
  };

  return (
    <div ref={scroller} className={`${s.scroller} rise`}>
      <div className={s.day} style={{ height: (totalMin / 60) * HOUR_PX }}>
        {Array.from({ length: Math.round(totalMin / 60) }, (_, h) => (
          <div key={h} className={s.hour} style={{ top: h * HOUR_PX }}>
            <span>{clock(h * 60)}</span>
          </div>
        ))}
        <div
          className={s.canvas}
          data-testid="timeline"
          onPointerDown={onPointerDown}
          onPointerMove={(e) => {
            if (drag) setDrag({ ...drag, head: minuteAt(e) });
          }}
          onPointerUp={() => {
            if (!drag) return;
            const from = Math.min(drag.anchor, drag.head);
            const to = Math.max(drag.anchor, drag.head);
            setDrag(null);
            create(from, to > from ? to : from + 30);
          }}
          onPointerCancel={() => {
            setDrag(null);
          }}
          onClick={(e) => {
            // Touch scrolls with a drag, so there a tap makes a half-hour entry instead.
            const native = e.nativeEvent as unknown as { pointerType?: string };
            if (e.target !== e.currentTarget || native.pointerType === 'mouse') return;
            const box = e.currentTarget.getBoundingClientRect();
            const from = Math.floor(((e.clientY - box.top) / HOUR_PX) * 2) * 30;
            create(from, from + 30);
          }}
        >
          {blocks.map(({ entry, ms, start, end, col, cols }) => (
            <button
              key={entry.id}
              type="button"
              className={s.block}
              data-running={entry.end === null || undefined}
              data-overlaps={entry.overlaps || undefined}
              data-short={end - start < 45 || undefined}
              data-testid="timeline-block"
              style={
                {
                  '--color': color(entry),
                  top: (start / 60) * HOUR_PX,
                  height: ((end - start) / 60) * HOUR_PX - 3,
                  left: `${String((col / cols) * 100)}%`,
                  width: `calc(${String(100 / cols)}% - 4px)`,
                } as CSSProperties
              }
              onClick={() => {
                onOpen(entry);
              }}
            >
              <b>{entryLabel(entry)}</b>
              <span>
                {duration(ms)}
                {entry.task && ` · ${entry.task.goalName}`}
              </span>
            </button>
          ))}
          {drag && drag.head !== drag.anchor && (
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
          {nowMin !== null && <div className={s.now} style={{ top: (nowMin / 60) * HOUR_PX }} />}
        </div>
      </div>
    </div>
  );
}
