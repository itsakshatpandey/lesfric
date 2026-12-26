import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { addDays, shortDate, todayIn } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { describeDetours, applyEdits, type Edit } from '../domain/drafts';
import { useCollectDeps } from '../hooks/collect-context';
import { useDay, useRules, useWrite } from '../hooks/queries';
import { DraftCard, length, useClock } from './DraftCard';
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
  const clear = drafts.filter((d) => !d.existing.length && !d.unmapped && !d.mixed);
  const approveAll = useWrite(async () => {
    for (const d of clear) {
      await api.approve({
        start: d.start,
        end: d.end,
        title: d.title,
        description: describeDetours(d.detours) || null,
        categoryId: d.categoryId,
        taskId: d.taskId,
        focus: d.focus,
      });
    }
  });
  const restore = useWrite((id: string) => api.restore(id));
  const live = day.data?.live;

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
      <ErrorNote error={day.error ?? approveAll.error ?? restore.error} />

      {day.data && (
        <>
          {date === today && <LiveTimer live={day.data.live} />}
          <DayStats day={day.data} />
          <Distractions items={day.data.distractions} />
        </>
      )}

      {drafts.length > 0 && <h2 className={s.section}>To review · {drafts.length}</h2>}
      {day.data && drafts.length === 0 && !live && (
        <p className={s.empty}>
          {day.data.devices.length === 0
            ? 'No device has sent anything yet.'
            : 'Nothing to review on this day.'}
        </p>
      )}
      <div className={s.list}>
        {drafts.map((d, i) => (
          <DraftCard
            key={`${d.start}-${d.end}`}
            draft={d}
            rules={rules.data ?? []}
            canJoin={i < drafts.length - 1 && drafts[i + 1] === all[all.indexOf(d) + 1]}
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
