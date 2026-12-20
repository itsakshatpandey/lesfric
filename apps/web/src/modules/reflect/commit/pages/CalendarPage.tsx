import { ChevronLeft, ChevronRight, Flag, GripVertical, Plus, Repeat2 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { addDays, shortDate } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DayCard } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Pills } from '../../../../shared/ui/Pills';
import type { Calendar, ScheduledTask, Task } from '../api/commit-api';
import { CommitTabs } from '../components/CommitTabs';
import { ScheduleDialog, type ScheduleTarget } from '../components/ScheduleDialog';
import { addMonths, clockOf, visibleDates } from '../domain/calendar';
import { useCalendar, useOpenTasks, useReschedule, useSchedule, useToday } from '../hooks/queries';
import s from './calendar.module.css';

type View = 'week' | 'month';
const views = ['week', 'month'] as const;
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Monday is 0, as in [weekdays]. */
const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

const HOUR_PX = 48;
const SNAP = 15;

/** What is being dragged: a task from the side list, or something already on the calendar. */
type Dragged = { kind: 'task'; id: string } | { kind: 'item'; id: string; grab: number };

const TYPE = 'application/x-lesfric-schedule';

function startDrag(e: DragEvent, dragged: Dragged) {
  e.dataTransfer.setData(TYPE, JSON.stringify(dragged));
  e.dataTransfer.effectAllowed = 'move';
}

function draggedFrom(e: DragEvent): Dragged | null {
  const raw = e.dataTransfer.getData(TYPE);
  return raw ? (JSON.parse(raw) as Dragged) : null;
}

function allowDrop(e: DragEvent) {
  if (!e.dataTransfer.types.includes(TYPE)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
}

function useDrops(items: ScheduledTask[]) {
  const schedule = useSchedule();
  const move = useReschedule();
  return {
    error: schedule.error ?? move.error,
    /** `minute` null drops on a day without choosing a time. */
    drop(e: DragEvent, date: string, minute: number | null, keepTimes: boolean) {
      const dragged = draggedFrom(e);
      if (!dragged) return;
      e.preventDefault();
      if (dragged.kind === 'task') {
        const start = minute === null ? null : Math.min(minute, 1380);
        schedule.mutate({
          taskId: dragged.id,
          date,
          start,
          end: start === null ? null : start + 60,
        });
        return;
      }
      const item = items.find((i) => i.id === dragged.id);
      if (!item) return;
      if (keepTimes) {
        move.mutate({ id: item.id, patch: { date } });
      } else if (minute === null) {
        move.mutate({ id: item.id, patch: { date, start: null, end: null } });
      } else {
        const length = item.start !== null && item.end !== null ? item.end - item.start : 60;
        const snapped = Math.round((minute - dragged.grab) / SNAP) * SNAP;
        const start = Math.min(Math.max(0, snapped), 1440 - length);
        move.mutate({ id: item.id, patch: { date, start, end: start + length } });
      }
    },
  };
}

type Drops = ReturnType<typeof useDrops>;
type Open = (target: ScheduleTarget) => void;

function Chip({ item, open, time }: { item: ScheduledTask; open: Open; time?: boolean }) {
  return (
    <button
      type="button"
      className={s.chip}
      data-done={item.done || undefined}
      data-testid="calendar-chip"
      draggable
      onDragStart={(e) => {
        startDrag(e, { kind: 'item', id: item.id, grab: 0 });
      }}
      onClick={(e) => {
        e.stopPropagation();
        open({ kind: 'edit', item });
      }}
      title={item.task.name}
    >
      {time && item.start !== null && <small className="mono">{clockOf(item.start)}</small>}
      <span>{item.task.name}</span>
    </button>
  );
}

function Markers({ data, date, open }: { data: Calendar; date: string; open: Open }) {
  return (
    <>
      {data.deadlines
        .filter((d) => d.date === date)
        .map((d) => (
          <button
            key={`d-${d.task.id}`}
            type="button"
            className={s.marker}
            data-kind="deadline"
            title={`Due: ${d.task.name}`}
            onClick={(e) => {
              e.stopPropagation();
              open({ kind: 'new', date, start: null, end: null, taskId: d.task.id });
            }}
          >
            <Flag size={12} />
            <span>{d.task.name}</span>
          </button>
        ))}
      {data.recurring
        .filter((r) => r.date === date)
        .map((r) => (
          <button
            key={`r-${r.task.id}`}
            type="button"
            className={s.marker}
            data-kind="recurring"
            data-done={r.done || undefined}
            title={`Repeats: ${r.task.name}`}
            onClick={(e) => {
              e.stopPropagation();
              open({ kind: 'new', date, start: 540, end: 600, taskId: r.task.id });
            }}
          >
            <Repeat2 size={12} />
            <span>{r.task.name}</span>
          </button>
        ))}
    </>
  );
}

function Month({
  dates,
  anchor,
  today,
  data,
  drops,
  open,
}: {
  dates: string[];
  anchor: string;
  today: string;
  data: Calendar;
  drops: Drops;
  open: Open;
}) {
  return (
    <div className={`${s.month ?? ''} rise`}>
      {weekdays.map((d) => (
        <div key={d} className={s.weekday}>
          {d}
        </div>
      ))}
      {dates.map((date) => (
        <div
          key={date}
          className={s.cell}
          data-testid="calendar-day"
          data-date={date}
          data-today={date === today || undefined}
          data-outside={date.slice(0, 7) !== anchor.slice(0, 7) || undefined}
          onDragOver={allowDrop}
          onDrop={(e) => {
            drops.drop(e, date, null, true);
          }}
          onClick={() => {
            open({ kind: 'new', date, start: null, end: null });
          }}
        >
          <button type="button" className={s.date} aria-label={`Add a task on ${date}`}>
            {Number(date.slice(8))}
            <Plus size={13} />
          </button>
          {data.scheduled
            .filter((i) => i.date === date)
            .map((item) => (
              <Chip key={item.id} item={item} open={open} time />
            ))}
          <Markers data={data} date={date} open={open} />
        </div>
      ))}
    </div>
  );
}

/** Splits overlapping blocks of one day into side-by-side columns. */
function inColumns(items: ScheduledTask[]) {
  const sorted = items
    .flatMap((item) =>
      item.start !== null && item.end !== null ? [{ item, start: item.start, end: item.end }] : [],
    )
    .sort((a, b) => a.start - b.start);
  const out: { item: ScheduledTask; start: number; end: number; col: number; cols: number }[] = [];
  let group: typeof out = [];
  let ends: number[] = [];
  const close = () => {
    for (const b of group) b.cols = ends.length;
    out.push(...group);
    group = [];
    ends = [];
  };
  for (const b of sorted) {
    if (ends.length > 0 && ends.every((e) => e <= b.start)) close();
    let col = ends.findIndex((e) => e <= b.start);
    if (col === -1) col = ends.length;
    ends[col] = b.end;
    group.push({ ...b, col, cols: 1 });
  }
  close();
  return out;
}

function Block({ block, open }: { block: ReturnType<typeof inColumns>[number]; open: Open }) {
  const move = useReschedule();
  const [resizing, setResizing] = useState<{ y: number; end: number; now: number } | null>(null);
  const { item, start, col, cols } = block;
  const end = resizing?.now ?? block.end;
  return (
    <div
      className={s.block}
      data-done={item.done || undefined}
      data-testid="calendar-block"
      role="button"
      tabIndex={0}
      draggable={!resizing}
      style={{
        top: (start / 60) * HOUR_PX,
        height: ((end - start) / 60) * HOUR_PX - 2,
        left: `${String((col / cols) * 100)}%`,
        width: `calc(${String(100 / cols)}% - 2px)`,
      }}
      onDragStart={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        startDrag(e, {
          kind: 'item',
          id: item.id,
          grab: ((e.clientY - box.top) / HOUR_PX) * 60,
        });
      }}
      onClick={(e) => {
        e.stopPropagation();
        open({ kind: 'edit', item });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') open({ kind: 'edit', item });
      }}
    >
      <b>{item.task.name}</b>
      <span className="mono">
        {clockOf(start)} – {clockOf(end)}
      </span>
      <i
        className={s.resize}
        data-testid="calendar-resize"
        aria-hidden="true"
        onClick={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setResizing({ y: e.clientY, end: block.end, now: block.end });
        }}
        onPointerMove={(e) => {
          if (!resizing) return;
          const raw = resizing.end + ((e.clientY - resizing.y) / HOUR_PX) * 60;
          const snapped = Math.round(raw / SNAP) * SNAP;
          setResizing({ ...resizing, now: Math.min(1440, Math.max(start + SNAP, snapped)) });
        }}
        onPointerUp={() => {
          if (!resizing) return;
          if (resizing.now === block.end) {
            setResizing(null);
            return;
          }
          move.mutate(
            { id: item.id, patch: { end: resizing.now } },
            {
              onSettled: () => {
                setResizing(null);
              },
            },
          );
        }}
        onPointerCancel={() => {
          setResizing(null);
        }}
      />
    </div>
  );
}

function Week({
  dates,
  today,
  data,
  drops,
  open,
}: {
  dates: string[];
  today: string;
  data: Calendar;
  drops: Drops;
  open: Open;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 7 * HOUR_PX });
  }, []);
  const minuteAt = (e: { clientY: number; currentTarget: Element }) =>
    ((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR_PX) * 60;
  return (
    <div
      ref={scroller}
      className={`${s.week ?? ''} rise`}
      data-single={dates.length === 1 || undefined}
      style={{ '--days': dates.length } as CSSProperties}
    >
      <div className={s.weekTop}>
        {dates.length > 1 && (
          <div className={s.weekHeads}>
            <span />
            {dates.map((date) => (
              <div key={date} className={s.weekHead} data-today={date === today || undefined}>
                <span>{weekdays[weekdayOf(date)]}</span>
                <b>{Number(date.slice(8))}</b>
              </div>
            ))}
          </div>
        )}
        <div className={s.allDay}>
          <span className={s.allDayLabel}>Any time</span>
          {dates.map((date) => (
            <div
              key={date}
              className={s.allDayCell}
              data-testid="calendar-all-day"
              data-date={date}
              onDragOver={allowDrop}
              onDrop={(e) => {
                drops.drop(e, date, null, false);
              }}
              onClick={() => {
                open({ kind: 'new', date, start: null, end: null });
              }}
            >
              {data.scheduled
                .filter((i) => i.date === date && i.start === null)
                .map((item) => (
                  <Chip key={item.id} item={item} open={open} />
                ))}
              <Markers data={data} date={date} open={open} />
            </div>
          ))}
        </div>
      </div>
      <div className={s.hours} style={{ height: 24 * HOUR_PX }}>
        <div className={s.gutter}>
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="mono" style={{ top: h * HOUR_PX }}>
              {clockOf(h * 60)}
            </span>
          ))}
        </div>
        {dates.map((date) => (
          <div
            key={date}
            className={s.column}
            data-testid="calendar-column"
            data-date={date}
            data-today={date === today || undefined}
            style={{ '--hour': `${String(HOUR_PX)}px` } as CSSProperties}
            onDragOver={allowDrop}
            onDrop={(e) => {
              drops.drop(e, date, Math.round(minuteAt(e) / SNAP) * SNAP, false);
            }}
            onClick={(e) => {
              if (e.target !== e.currentTarget) return;
              const start = Math.min(1380, Math.floor(minuteAt(e) / 30) * 30);
              open({ kind: 'new', date, start, end: start + 60 });
            }}
          >
            {inColumns(data.scheduled.filter((i) => i.date === date)).map((block) => (
              <Block key={block.item.id} block={block} open={open} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** One day of the calendar, for the Reflect day page. */
export function DayCalendar({ date }: { date: string }) {
  const today = useToday();
  const calendar = useCalendar(date, date);
  const data = calendar.data ?? { scheduled: [], deadlines: [], recurring: [] };
  const drops = useDrops(data.scheduled);
  const [target, setTarget] = useState<ScheduleTarget | null>(null);
  return (
    <DayCard title="Calendar">
      <ErrorNote error={calendar.error ?? drops.error} />
      <div className={s.dayView}>
        <Week dates={[date]} today={today} data={data} drops={drops} open={setTarget} />
      </div>
      {target && (
        <ScheduleDialog
          target={target}
          onClose={() => {
            setTarget(null);
          }}
        />
      )}
    </DayCard>
  );
}

function TaskShelf({ today, open }: { today: string; open: Open }) {
  const tasks = useOpenTasks();
  const groups = new Map<string, Task[]>();
  for (const task of tasks.data ?? []) {
    const key = task.goalId ? task.goalName : 'No goal';
    groups.set(key, [...(groups.get(key) ?? []), task]);
  }
  return (
    <aside className={s.shelf} aria-label="Open tasks">
      <h2>Tasks</h2>
      <p>Drag one onto a day or a time.</p>
      <ErrorNote error={tasks.error} />
      {tasks.data?.length === 0 && <p>No open tasks. Click a day to make one.</p>}
      {[...groups].map(([goal, list]) => (
        <section key={goal}>
          <h3>{goal}</h3>
          {list.map((task) => (
            <div
              key={task.id}
              className={s.task}
              data-testid="shelf-task"
              draggable
              onDragStart={(e) => {
                startDrag(e, { kind: 'task', id: task.id });
              }}
            >
              <GripVertical size={14} aria-hidden="true" />
              <span>
                {task.name}
                {task.deadline && <small>due {shortDate(task.deadline, today)}</small>}
              </span>
              <button
                type="button"
                aria-label={`Schedule ${task.name}`}
                title="Schedule"
                onClick={() => {
                  open({ kind: 'new', date: today, start: null, end: null, taskId: task.id });
                }}
              >
                <Plus size={15} />
              </button>
            </div>
          ))}
        </section>
      ))}
    </aside>
  );
}

const monthName = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function CalendarPage() {
  const today = useToday();
  const [view, setView] = useState<View>(() =>
    window.matchMedia('(max-width: 700px)').matches ? 'month' : 'week',
  );
  const [anchor, setAnchor] = useState(today);
  const [target, setTarget] = useState<ScheduleTarget | null>(null);
  const dates = visibleDates(view, anchor);
  const first = dates[0] ?? today;
  const last = dates[dates.length - 1] ?? today;
  const calendar = useCalendar(first, last);
  const data = calendar.data ?? { scheduled: [], deadlines: [], recurring: [] };
  const drops = useDrops(data.scheduled);

  const step = (n: number) => {
    setAnchor(view === 'week' ? addDays(anchor, n * 7) : addMonths(anchor, n));
  };
  const label =
    view === 'week'
      ? `${shortDate(first, today)} – ${shortDate(last, today)}`
      : monthName.format(new Date(`${anchor}T00:00:00Z`));

  return (
    <div className={s.page}>
      <CommitTabs />
      <div className={s.head}>
        <h1 className={`${s.title ?? ''} rise`}>{label}</h1>
        <div className={s.controls}>
          <Button
            icon
            aria-label={`Previous ${view}`}
            onClick={() => {
              step(-1);
            }}
          >
            <ChevronLeft size={18} />
          </Button>
          <Button
            onClick={() => {
              setAnchor(today);
            }}
          >
            Today
          </Button>
          <Button
            icon
            aria-label={`Next ${view}`}
            onClick={() => {
              step(1);
            }}
          >
            <ChevronRight size={18} />
          </Button>
          <Pills label="Calendar view" small options={views} value={view} onChange={setView} />
        </div>
      </div>
      <ErrorNote error={calendar.error ?? drops.error} />
      <div className={s.layout}>
        {view === 'week' ? (
          <Week dates={dates} today={today} data={data} drops={drops} open={setTarget} />
        ) : (
          <Month
            dates={dates}
            anchor={anchor}
            today={today}
            data={data}
            drops={drops}
            open={setTarget}
          />
        )}
        <TaskShelf today={today} open={setTarget} />
      </div>
      {target && (
        <ScheduleDialog
          target={target}
          onClose={() => {
            setTarget(null);
          }}
        />
      )}
    </div>
  );
}
