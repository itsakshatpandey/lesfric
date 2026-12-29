import { Plus } from 'lucide-react';
import { useState } from 'react';
import { todayIn, zonedParts } from '../../../../shared/lib/dates';
import { DayCard, dayStyles as d } from '../../../../shared/ui/DayCard';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Select } from '../../../../shared/ui/Field';
import { Markdown } from '../../../../shared/ui/Markdown';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { CaptureEvent, Feeling, Moment, Thought } from '../api/capture-api';
import { dailyMood } from '../domain/mood';
import { clockText } from '../domain/when';
import { useCaptureDeps } from '../hooks/capture-context';
import {
  useCategoryOptions,
  useDeleteJournal,
  useDeletePlan,
  useEventsOn,
  useFeelings,
  useFeelingTypes,
  useJournalsOn,
  usePlanOn,
  useSavedJournal,
  useSavedPlan,
  useProgressOn,
  useThoughts,
  useWriteJournal,
  useWritePlan,
} from '../hooks/queries';
import { DayTextDialog } from './DayTextDialog';
import { EventDialog } from './EventDialog';
import { FeelingDialog } from './FeelingDialog';
import { ProgressDialog } from './ProgressDialog';
import { ThoughtCheck } from './ThoughtCheck';
import { ThoughtDialog } from './ThoughtDialog';
import marks from './impressions.module.css';

/** When a new record on `date` most likely happened. Nothing for today, which means now. */
function usePreset(date: string, minutes: number) {
  const { timezone } = useCaptureDeps();
  return date === todayIn(timezone) ? undefined : { date, minutes };
}

function useClock() {
  const { timezone } = useCaptureDeps();
  return (iso: string) => clockText(zonedParts(new Date(iso), timezone).minutes);
}

const usualMinutes: Record<Moment, number> = { start: 540, day: 780, end: 1439 };
const momentTitle: Record<Moment, string> = {
  start: 'How the day started',
  day: 'Feelings and thoughts',
  end: 'How the day ended',
};

type Open = { kind: 'feeling'; feeling?: Feeling } | { kind: 'thought'; thought?: Thought } | null;

/** The feelings and thoughts logged for one part of one day. */
export function DayMoment({ date, moment }: { date: string; moment: Moment }) {
  const feelings = useFeelings({ from: date, to: date });
  const thoughts = useThoughts({ from: date, to: date });
  const unsaved = useUnsaved();
  const types = useFeelingTypes();
  const clock = useClock();
  const preset = usePreset(date, usualMinutes[moment]);
  const [open, setOpen] = useState<Open>(null);
  const close = () => {
    setOpen(null);
  };

  const felt = (feelings.data ?? []).filter((f) => f.moment === moment);
  const thought = (thoughts.data ?? []).filter((t) => t.moment === moment);
  return (
    <DayCard
      title={momentTitle[moment]}
      action={
        <span className={d.actions}>
          <button
            type="button"
            className={d.add}
            onClick={() => {
              setOpen({ kind: 'feeling' });
            }}
          >
            <Plus size={14} />
            Feeling
          </button>
          <button
            type="button"
            className={d.add}
            onClick={() => {
              setOpen({ kind: 'thought' });
            }}
          >
            <Plus size={14} />
            Thought
          </button>
        </span>
      }
    >
      <ErrorNote error={feelings.error ?? thoughts.error} />
      {felt.length + thought.length === 0 ? (
        <p className={d.empty}>Nothing written down.</p>
      ) : (
        <ul className={d.list}>
          {felt.map((f) => {
            const type = types.data?.find((t) => t.id === f.feelingTypeId);
            return (
              <li key={f.id} {...unsaved(f.id)}>
                <button
                  type="button"
                  className={d.row}
                  onClick={() => {
                    setOpen({ kind: 'feeling', feeling: f });
                  }}
                >
                  <i className={d.dot} style={{ background: type?.color }} />
                  <span className={d.body}>
                    <b>{type?.name ?? 'Feeling'}</b>
                    {f.note && <span className={d.clamp}>{f.note}</span>}
                  </span>
                  <span className={d.when}>{clock(f.at)}</span>
                </button>
              </li>
            );
          })}
          {thought.map((t) => (
            <li key={t.id} {...unsaved(t.id)} className={marks.line}>
              {t.actionable && <ThoughtCheck thought={t} />}
              <button
                type="button"
                className={d.row}
                onClick={() => {
                  setOpen({ kind: 'thought', thought: t });
                }}
              >
                <span className={d.body}>
                  <small>Thought</small>
                  <span className={d.clamp}>{t.text}</span>
                </span>
                <span className={d.when}>{clock(t.at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open?.kind === 'feeling' &&
        (open.feeling ? (
          <FeelingDialog feeling={open.feeling} onClose={close} />
        ) : (
          <FeelingDialog moment={moment} preset={preset} onClose={close} />
        ))}
      {open?.kind === 'thought' &&
        (open.thought ? (
          <ThoughtDialog thought={open.thought} onClose={close} />
        ) : (
          <ThoughtDialog moment={moment} preset={preset} onClose={close} />
        ))}
    </DayCard>
  );
}

export function DayPlan({ date }: { date: string }) {
  const plans = usePlanOn(date);
  const write = useWritePlan();
  const remove = useDeletePlan();
  const [open, setOpen] = useState(false);
  const plan = plans.data;
  return (
    <DayCard
      title="Plan"
      action={
        !plan && (
          <button
            type="button"
            className={d.add}
            onClick={() => {
              setOpen(true);
            }}
          >
            <Plus size={14} />
            Write
          </button>
        )
      }
    >
      <ErrorNote error={plans.error} />
      {plan ? (
        <ul className={d.list}>
          <li>
            <button
              type="button"
              className={d.row}
              onClick={() => {
                setOpen(true);
              }}
            >
              <span className={`${d.body ?? ''} ${d.clamp ?? ''}`}>{plan.text}</span>
            </button>
          </li>
        </ul>
      ) : (
        <p className={d.empty}>No plan for this day.</p>
      )}
      {open && (
        <DayTextDialog
          title={plan ? 'Edit plan' : 'New plan'}
          label="The plan"
          placeholder="What do you want this day to look like?"
          useSaved={useSavedPlan}
          date={date}
          view
          allowFuture
          onSave={(day, text) => write.mutateAsync({ date: day, text })}
          onDelete={(day) => remove.mutateAsync(day)}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </DayCard>
  );
}

export function DayEvents({ date }: { date: string }) {
  const unsaved = useUnsaved();
  const events = useEventsOn(date);
  const preset = usePreset(date, usualMinutes.day);
  const [open, setOpen] = useState<{ event?: CaptureEvent } | null>(null);
  const close = () => {
    setOpen(null);
  };
  const shown = events.data ?? [];
  return (
    <DayCard
      title="Events"
      action={
        <button
          type="button"
          className={d.add}
          onClick={() => {
            setOpen({});
          }}
        >
          <Plus size={14} />
          Event
        </button>
      }
    >
      <ErrorNote error={events.error} />
      {shown.length === 0 ? (
        <p className={d.empty}>No events.</p>
      ) : (
        <ul className={d.list}>
          {shown.map((e) => (
            <li key={e.id} {...unsaved(e.id)}>
              <button
                type="button"
                className={d.row}
                onClick={() => {
                  setOpen({ event: e });
                }}
              >
                <span className={`${d.body ?? ''} ${d.clamp ?? ''}`}>{e.description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open &&
        (open.event ? (
          <EventDialog event={open.event} onClose={close} onDeleted={close} />
        ) : (
          <EventDialog preset={preset} onClose={close} />
        ))}
    </DayCard>
  );
}

function JournalDialog({
  categoryId,
  name,
  date,
  onClose,
}: {
  categoryId: string;
  name: string;
  date: string;
  onClose: () => void;
}) {
  const write = useWriteJournal();
  const remove = useDeleteJournal();
  const useSaved = (day: string) => useSavedJournal(categoryId, day);
  return (
    <DayTextDialog
      title={`${name} journal`}
      label="The page"
      placeholder="How did it go?"
      useSaved={useSaved}
      date={date}
      view
      onSave={(day, text) => write.mutateAsync({ categoryId, date: day, text })}
      onDelete={(day) => remove.mutateAsync({ categoryId, date: day })}
      onClose={onClose}
    />
  );
}

export function DayJournal({ date }: { date: string }) {
  const pages = useJournalsOn(date);
  const categories = useCategoryOptions();
  const [open, setOpen] = useState<string | null>(null);
  const all = categories.data ?? [];
  const nameOf = (id: string) => all.find((c) => c.id === id)?.name ?? 'Journal';
  const written = new Set((pages.data ?? []).map((p) => p.categoryId));
  const free = all.filter((c) => !written.has(c.id));
  return (
    <DayCard title="Journal">
      <ErrorNote error={pages.error ?? categories.error} />
      {pages.data?.length === 0 && all.length === 0 && (
        <p className={d.empty}>Make a category in Chronicle to journal about it.</p>
      )}
      {(pages.data ?? []).length > 0 && (
        <ul className={d.list}>
          {pages.data?.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className={d.row}
                onClick={() => {
                  setOpen(p.categoryId);
                }}
              >
                <span className={d.body}>
                  <b>{nameOf(p.categoryId)}</b>
                </span>
              </button>
              <Markdown source={p.body} />
            </li>
          ))}
        </ul>
      )}
      {free.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <Select
            label="Write about"
            value=""
            onChange={(id) => {
              if (id) setOpen(id);
            }}
            options={[
              { value: '', label: 'Choose a category' },
              ...free.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </div>
      )}
      {open && (
        <JournalDialog
          categoryId={open}
          name={nameOf(open)}
          date={date}
          onClose={() => {
            setOpen(null);
          }}
        />
      )}
    </DayCard>
  );
}

export function DayProgress({ date }: { date: string }) {
  const unsaved = useUnsaved();
  const notes = useProgressOn(date);
  const [open, setOpen] = useState<{ id?: string } | null>(null);
  const shown = notes.data ?? [];
  const editing = shown.find((n) => n.id === open?.id);
  const close = () => {
    setOpen(null);
  };
  return (
    <DayCard
      title="Progress"
      action={
        <button
          type="button"
          className={d.add}
          onClick={() => {
            setOpen({});
          }}
        >
          <Plus size={14} />
          Progress
        </button>
      }
    >
      <ErrorNote error={notes.error} />
      {shown.length === 0 ? (
        <p className={d.empty}>Nothing noted as progress.</p>
      ) : (
        <ul className={d.list}>
          {shown.map((n) => (
            <li key={n.id} {...unsaved(n.id)}>
              <button
                type="button"
                className={d.row}
                onClick={() => {
                  setOpen({ id: n.id });
                }}
              >
                <span className={`${d.body ?? ''} ${d.clamp ?? ''}`}>{n.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open &&
        (editing ? (
          <ProgressDialog note={editing} onClose={close} />
        ) : (
          <ProgressDialog date={date} onClose={close} />
        ))}
    </DayCard>
  );
}

/** The average feeling tone (-4..4) of each day in the range that has any feelings. */
export function useDailyMood(from: string, to: string): Map<string, number> {
  const { timezone } = useCaptureDeps();
  const feelings = useFeelings({ from, to });
  const types = useFeelingTypes();
  const tones = new Map((types.data ?? []).map((t) => [t.id, t.tone]));
  const days = dailyMood(
    (feelings.data ?? []).flatMap((f) => {
      const tone = tones.get(f.feelingTypeId);
      return tone === undefined ? [] : [{ day: zonedParts(new Date(f.at), timezone).date, tone }];
    }),
  );
  return new Map(days.map((x) => [x.day, x.average]));
}
