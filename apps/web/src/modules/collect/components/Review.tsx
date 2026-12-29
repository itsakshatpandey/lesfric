import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import {
  describeDetours,
  applyEdits,
  draftKey,
  nextOnDevice,
  rivals,
  type Edit,
} from '../domain/drafts';
import { dayBlocks, DayCalendar } from './DayCalendar';
import { useCollectDeps } from '../hooks/collect-context';
import { useDay, useRules, useClear, useWrite } from '../hooks/queries';
import { length } from '../domain/duration';
import { DraftCard, useClock } from './DraftCard';
import { DayStats, Distractions, LiveTimer } from './Overview';
import s from './collect.module.css';

export function Review() {
  const { api, timezone } = useCollectDeps();
  const clock = useClock();
  const today = todayIn(timezone);
  const [date, setDate] = useState(today);
  const [edits, setEdits] = useState<Edit[]>([]);
  const [showCovered, setShowCovered] = useState(false);
  const day = useDay(date, date === today);
  const rules = useRules();

  const all = applyEdits(day.data?.drafts ?? [], edits);
  const drafts = all.filter((d) => showCovered || !d.covered);
  const covered = all.filter((d) => d.covered).length;
  // Only what needs no decision: nothing logged there yet, and a known activity.
  const clear = drafts.filter(
    (d) => !d.existing.length && !d.unmapped && !d.mixed && !rivals(drafts, d).length,
  );
  const approveAll = useClear<undefined>('Approving time', clear, async () => {
    for (const d of clear) {
      await api.approve({
        start: d.start,
        end: d.end,
        title: d.title,
        description: describeDetours(d.detours) || null,
        categoryId: d.categoryId,
        taskId: d.taskId,
        focus: d.focus,
        device: d.deviceId,
      });
    }
  });
  const restore = useWrite((id: string) => api.restore(id));
  const lives = date === today ? (day.data?.lives ?? []) : [];

  const go = (to: string) => {
    setDate(to);
    setEdits([]);
  };

  return (
    <>
      <div className={s.bar}>
        <Button
          icon
          aria-label="Previous day"
          onClick={() => {
            go(addDays(date, -1));
          }}
        >
          <ChevronLeft size={18} />
        </Button>
        <b>{date === today ? 'Today' : shortDate(date, today)}</b>
        <Button
          icon
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => {
            go(addDays(date, 1));
          }}
        >
          <ChevronRight size={18} />
        </Button>
        <span />
        {clear.length > 1 && (
          <Button
            disabled={approveAll.isPending}
            onClick={() => {
              approveAll.mutate(undefined);
            }}
          >
            Approve {clear.length} clear ones
          </Button>
        )}
      </div>
      <ErrorNote error={day.error ?? restore.error} />

      {day.data && (
        <>
          {date === today &&
            (lives.length === 0 ? (
              <LiveTimer live={null} />
            ) : (
              lives.map((live) => <LiveTimer key={live.deviceId} live={live} />)
            ))}
          <DayStats day={day.data} />
          <Distractions items={day.data.distractions} />
        </>
      )}

      {day.data && (
        <DayCalendar
          date={date}
          lanes={dayBlocks(day.data, drafts, (d) => {
            document.getElementById(draftKey(d))?.scrollIntoView({ behavior: 'smooth' });
          })}
        />
      )}

      {drafts.length > 0 && <h2 className={s.section}>To review · {drafts.length}</h2>}
      {day.data && drafts.length === 0 && lives.length === 0 && (
        <p className={s.empty}>
          {day.data.devices.length === 0
            ? 'No device has sent anything yet.'
            : 'Nothing to review on this day.'}
        </p>
      )}
      <div className={s.list}>
        {drafts.map((d) => (
          <DraftCard
            key={`${draftKey(d)} ${d.end}`}
            draft={d}
            rules={rules.data ?? []}
            rivals={rivals(drafts, d)}
            canJoin={nextOnDevice(drafts, d) !== undefined}
            onEdit={(edit) => {
              setEdits((list) => [...list, edit]);
            }}
          />
        ))}
      </div>

      {covered > 0 && (
        <Button
          variant="ghost"
          onClick={() => {
            setShowCovered(!showCovered);
          }}
        >
          {showCovered ? 'Hide' : 'Show'} {covered} already logged
        </Button>
      )}
      {day.data && day.data.leftovers.length > 0 && (
        <p className={s.note}>
          Too short to log:{' '}
          {day.data.leftovers
            .slice(0, 8)
            .map((l) => `${l.label} ${length(l.seconds * 1000)}`)
            .join(', ')}
        </p>
      )}
      {day.data?.interactions.map((i) => (
        <p key={i.start} className={s.note}>
          {clock(i.start)} – {clock(i.end)} kept as an interaction only
        </p>
      ))}
      {day.data?.discarded.map((d) => (
        <p key={d.id} className={s.note}>
          Discarded {clock(d.start)} – {clock(d.end)}{' '}
          <Button
            variant="ghost"
            onClick={() => {
              restore.mutate(d.id);
            }}
          >
            Restore
          </Button>
        </p>
      ))}
      {day.data && day.data.devices.length > 0 && (
        <p className={s.note}>
          {day.data.devices.map((d) => `${d.name}: up to ${clock(d.upTo)}`).join(' · ')}
        </p>
      )}
    </>
  );
}
