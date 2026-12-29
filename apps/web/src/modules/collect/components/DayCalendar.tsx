import { useState, type CSSProperties } from 'react';
import { Pills } from '../../../shared/ui/Pills';
import { zonedParts } from '../../../shared/lib/dates';
import type { Day, Draft } from '../api/collect-api';
import { useCollectDeps } from '../hooks/collect-context';
import { EntryTask } from './EntryTask';
import s from './day-calendar.module.css';

export interface Block {
  key: string;
  start: string;
  end: string;
  label: string;
  /** `open` waits for a choice, `chosen` is an entry, `seen` is only what was tracked. */
  kind: 'open' | 'chosen' | 'seen' | 'short';
  detail?: string | undefined;
  /** Set on entries, which can be linked to a task. */
  entryId?: string | undefined;
  onClick?: (() => void) | undefined;
}

export interface Lane {
  name: string;
  blocks: Block[];
}

/** One lane for each device with something to choose, after what has already been chosen. */
export function dayBlocks(day: Day, drafts: Draft[], onDraft: (d: Draft) => void): Lane[] {
  const chosen: Lane = {
    name: 'Entries',
    blocks: day.entries.map((e) => ({
      key: e.id,
      entryId: e.id,
      start: e.start,
      end: e.end ?? new Date().toISOString(),
      label: e.label,
      kind: 'chosen',
    })),
  };
  const lanes = day.devices.map((device) => ({
    name: device.name,
    blocks: drafts
      .filter((d) => d.deviceId === device.id)
      .map<Block>((d) => ({
        key: `${d.deviceId} ${d.start}`,
        start: d.start,
        end: d.end,
        label: d.label,
        kind: 'open',
        onClick: () => {
          onDraft(d);
        },
      })),
  }));
  return [chosen, ...lanes].filter((lane) => lane.blocks.length > 0);
}

/** Puts overlapping blocks side by side: each takes the first column that is free by then. */
function columns(blocks: Block[]) {
  const ends: number[] = [];
  const placed = [...blocks]
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((block) => {
      const start = Date.parse(block.start);
      let column = ends.findIndex((end) => end <= start);
      if (column < 0) column = ends.length;
      ends[column] = Date.parse(block.end);
      return { block, column };
    });
  return { placed, count: Math.max(1, ends.length) };
}

/** A day as a calendar: a lane for each device, or all of them on one with overlaps kept. */
export function DayCalendar({ date, lanes }: { date: string; lanes: Lane[] }) {
  const { timezone } = useCollectDeps();
  const [view, setView] = useState<'By device' | 'Merged'>('By device');
  const [picked, setPicked] = useState<Block & { lane: string }>();
  const all = lanes.flatMap((lane) => lane.blocks.map((b) => ({ ...b, lane: lane.name })));
  if (all.length === 0) return null;

  /** Minutes from the start of this day, so a stretch past midnight stays at the bottom. */
  const minute = (iso: string) => {
    const at = zonedParts(new Date(iso), timezone);
    return at.date < date ? 0 : at.date > date ? 24 * 60 : at.minutes;
  };
  const clock = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
  const from = Math.floor(Math.min(...all.map((b) => minute(b.start))) / 60) * 60;
  const to = Math.ceil(Math.max(...all.map((b) => minute(b.end))) / 60) * 60;
  const shown: Lane[] =
    view === 'Merged'
      ? [
          {
            name: 'All devices',
            blocks: all.map((b) => ({ ...b, detail: b.lane })),
          },
        ]
      : lanes;

  return (
    <section className={s.calendar} aria-label="Day calendar">
      <Pills
        label="Calendar"
        options={['By device', 'Merged']}
        value={view}
        onChange={setView}
        small
      />
      <div className={s.scroll}>
        <div className={s.grid} style={{ '--minutes': to - from } as CSSProperties}>
          <div className={s.hours}>
            <b>&nbsp;</b>
            <div className={s.body}>
              {Array.from({ length: (to - from) / 60 + 1 }, (_, i) => (
                <span key={i} style={{ '--at': i * 60 } as CSSProperties}>
                  {clock(from + i * 60)}
                </span>
              ))}
            </div>
          </div>
          {shown.map((lane) => {
            const { placed, count } = columns(lane.blocks);
            return (
              <div key={lane.name} className={s.lane}>
                <b title={lane.name}>{lane.name}</b>
                <div className={s.body}>
                  {placed.map(({ block, column }) => (
                    <button
                      key={block.key}
                      type="button"
                      className={s.block}
                      data-kind={block.kind}
                      style={
                        {
                          '--at': minute(block.start) - from,
                          '--for': Math.max(1, minute(block.end) - minute(block.start)),
                          '--column': column,
                          '--columns': count,
                        } as CSSProperties
                      }
                      title={`${block.label} ${clock(minute(block.start))} – ${clock(minute(block.end))}`}
                      onClick={() => {
                        setPicked({ ...block, lane: block.detail ?? lane.name });
                        block.onClick?.();
                      }}
                    >
                      {block.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {picked && (
        <p className={s.picked}>
          <b>{picked.label}</b> {clock(minute(picked.start))} – {clock(minute(picked.end))} ·{' '}
          {picked.lane}
        </p>
      )}
      {picked?.entryId && <EntryTask key={picked.entryId} date={date} entryId={picked.entryId} />}
    </section>
  );
}
