import { Clock3 } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { addDays, zonedInstant } from '../../../../shared/lib/dates';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Interaction } from '../api/connect-api';
import { inColumns } from '../domain/calendar';
import { clock, duration, nameList } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import { useMediums } from '../hooks/queries';
import { Avatars } from './Avatar';
import s from './calendar.module.css';

const HOUR_PX = 60;
const SNAP_MIN = 15;

interface Props {
  /** One date for the day view, seven for the week view. */
  dates: string[];
  today: string;
  items: Interaction[];
  namesOf: (personIds: string[]) => string[];
  now: number;
  onCreate: (start: Date, end: Date) => void;
  onCreateAllDay: (date: string) => void;
  onOpen: (item: Interaction) => void;
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });

/**
 * Interactions on a calendar: the ones without times sit in a strip on top, the rest
 * are blocks on the day. Drag (or tap) empty space to record one.
 */
export function Calendar({
  dates,
  today,
  items,
  namesOf,
  now,
  onCreate,
  onCreateAllDay,
  onOpen,
}: Props) {
  const mediums = useMediums();
  const { timezone } = useConnectDeps();
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ date: string; anchor: number; head: number } | null>(null);

  const days = dates.map((date) => {
    const start = zonedInstant(date, 0, timezone).getTime();
    const end = zonedInstant(addDays(date, 1), 0, timezone).getTime();
    const blocks = inColumns(
      items.flatMap((item) => {
        if (!item.start) return [];
        const from = Math.max(Date.parse(item.start), start);
        const to = Math.min(item.end ? Date.parse(item.end) : now, end);
        if (to < from || (to === from && item.end !== null) || from >= end) return [];
        const top = (from - start) / 60_000;
        // Very short interactions still get a block that can be clicked.
        return [
          { item, ms: to - from, start: top, end: Math.max((to - start) / 60_000, top + 24) },
        ];
      }),
    );
    const allDay = items.filter((item) => item.date === date);
    return { date, start, minutes: (end - start) / 60_000, blocks, allDay };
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

  function create(dayStart: number, from: number, to: number) {
    if (dayStart >= now) return;
    let start = dayStart + from * 60_000;
    let end = dayStart + to * 60_000;
    // Time that hasn't happened yet can't be recorded, so the selection is pulled back to now.
    if (end > now) {
      end = Math.floor(now / 60_000) * 60_000;
      start = Math.min(start, end - SNAP_MIN * 60_000);
    }
    onCreate(new Date(start), new Date(end));
  }

  const describe = (item: Interaction) =>
    item.kind === 'entry' ? (item.timeEntry?.label ?? '') : nameList(namesOf(item.personIds));
  const detail = (item: Interaction) =>
    [mediums.label(item.medium), item.summary ?? item.topic].filter(Boolean).join(' · ');

  return (
    <div className={`${s.calendar ?? ''} rise`} data-many={many || undefined}>
      <div className={s.top}>
        <span className={s.gutter}>here &amp; there</span>
        <div className={s.topColumns}>
          {days.map((day) => (
            <div key={day.date} className={s.topDay} data-today={day.date === today || undefined}>
              {many && (
                <div className={s.dayHead}>
                  <span>{weekday.format(new Date(`${day.date}T00:00:00Z`))}</span>
                  <b>{Number(day.date.slice(8))}</b>
                </div>
              )}
              {day.allDay.map((item) => (
                <button
                  key={item.id}
                  {...unsaved(item.id)}
                  type="button"
                  className={s.pill}
                  data-testid="all-day-item"
                  title={[describe(item), detail(item)].filter(Boolean).join(' — ')}
                  onClick={() => {
                    onOpen(item);
                  }}
                >
                  <Avatars names={namesOf(item.personIds)} size={20} />
                  <span>{describe(item)}</span>
                </button>
              ))}
              {day.date <= today && (
                <button
                  type="button"
                  className={s.addAllDay}
                  aria-label={`Add an all-day interaction on ${day.date}`}
                  onClick={() => {
                    onCreateAllDay(day.date);
                  }}
                >
                  +
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      <div ref={scroller} className={s.scroller}>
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
                data-testid="connect-calendar"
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
                onPointerUp={() => {
                  if (!drag) return;
                  const from = Math.min(drag.anchor, drag.head);
                  const to = Math.max(drag.anchor, drag.head);
                  setDrag(null);
                  create(day.start, from, to > from ? to : from + 30);
                }}
                onPointerCancel={() => {
                  setDrag(null);
                }}
                onClick={(e) => {
                  // Touch scrolls with a drag, so there a tap makes a half-hour block instead.
                  const native = e.nativeEvent as unknown as { pointerType?: string };
                  if (e.target !== e.currentTarget || native.pointerType === 'mouse') return;
                  const box = e.currentTarget.getBoundingClientRect();
                  const from = Math.floor(((e.clientY - box.top) / HOUR_PX) * 2) * 30;
                  create(day.start, from, from + 30);
                }}
              >
                {day.blocks.map(({ item, ms, start, end, col, cols }) => (
                  <button
                    key={`${item.kind}-${item.id}`}
                    {...unsaved(item.id)}
                    type="button"
                    className={s.block}
                    data-kind={item.kind}
                    data-short={end - start < 45 || undefined}
                    data-testid="connect-block"
                    title={[describe(item), duration(ms), detail(item)].filter(Boolean).join(' · ')}
                    style={{
                      top: (start / 60) * HOUR_PX,
                      height: ((end - start) / 60) * HOUR_PX - 3,
                      left: `${String((col / cols) * 100)}%`,
                      width: `calc(${String(100 / cols)}% - ${many ? '2px' : '4px'})`,
                    }}
                    onClick={() => {
                      onOpen(item);
                    }}
                  >
                    <span className={s.head}>
                      <Avatars names={namesOf(item.personIds)} size={20} />
                      <b>{describe(item)}</b>
                      {item.timeEntry && <Clock3 size={12} aria-label="In the time tracker" />}
                      <small className="mono">{duration(ms)}</small>
                    </span>
                    {detail(item) && <span className={s.detail}>{detail(item)}</span>}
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
                  <div
                    className={s.now}
                    style={{ top: ((now - day.start) / 3_600_000) * HOUR_PX }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
