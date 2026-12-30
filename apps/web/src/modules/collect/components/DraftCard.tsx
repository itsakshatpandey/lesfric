import { useState } from 'react';
import { zonedInstant, zonedParts } from '../../../shared/lib/dates';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Pills } from '../../../shared/ui/Pills';
import { Select, TextArea, TextField } from '../../../shared/ui/Field';
import type { Draft, Rule } from '../api/collect-api';
import { describeDetours, draftKey, type Edit } from '../domain/drafts';
import { length } from '../domain/duration';
import { DistractionChoice } from './DistractionChoice';
import { useCollectDeps } from '../hooks/collect-context';
import { useChoices, useClear, useWrite } from '../hooks/queries';
import s from './collect.module.css';

const two = (n: number) => String(n).padStart(2, '0');

export function useClock() {
  const { timezone } = useCollectDeps();
  return (iso: string) => {
    const { minutes } = zonedParts(new Date(iso), timezone);
    return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  };
}

export function DraftCard({
  draft,
  rules,
  onEdit,
  canJoin,
  rivals,
}: {
  draft: Draft;
  rules: Rule[];
  onEdit: (edit: Edit) => void;
  canJoin: boolean;
  /** Drafts of other devices over the same time. */
  rivals: Draft[];
}) {
  const { api, timezone, PeoplePicker } = useCollectDeps();
  const clock = useClock();
  const choices = useChoices();
  const [open, setOpen] = useState(false);
  const [talking, setTalking] = useState(false);
  const [medium, setMedium] = useState<'Text' | 'Call'>(
    draft.match?.value === 'call' ? 'Call' : 'Text',
  );
  const [summary, setSummary] = useState('');
  const [title, setTitle] = useState(draft.title ?? '');
  // Follows the choice of what counts until something is typed over it.
  const [typedNotes, setNotes] = useState<string | null>(null);
  const notes = typedNotes ?? describeDetours(draft.detours);
  const [categoryId, setCategoryId] = useState(draft.categoryId ?? '');
  const [taskId, setTaskId] = useState(draft.taskId ?? '');
  const [typedFocus, setFocusValue] = useState<string | null>(null);
  const focus = typedFocus ?? String(draft.focus);
  const [from, setFrom] = useState(clock(draft.start));
  const [to, setTo] = useState(clock(draft.end));
  const [personIds, setPersonIds] = useState<string[]>([]);
  const [always, setAlways] = useState(false);

  /** An untouched field keeps the exact instant, seconds and all. */
  const at = (value: string, original: string) => {
    if (value === clock(original)) return original;
    const [h = 0, m = 0] = value.split(':').map(Number);
    return zonedInstant(
      zonedParts(new Date(original), timezone).date,
      h * 60 + m,
      timezone,
    ).toISOString();
  };

  const match = draft.match;
  const known = rules.find((r) => r.match.by === match?.by && r.match.value === match.value);
  const changed = categoryId !== (draft.categoryId ?? '') || taskId !== (draft.taskId ?? '');
  // A rule that depends on duration is edited on the Mapping screen, so it isn't overwritten.
  const offerRule = match && changed && !known?.minMinutes;

  const approve = useClear('Approving time', [draft], async (freeOnly: boolean) => {
    if (offerRule && always) {
      await api.saveRule({
        match,
        kind: 'activity',
        label: title.trim() || null,
        categoryId: categoryId || null,
        taskId: taskId || null,
        minMinutes: null,
        shortCategoryId: null,
        auto: false,
      });
    }
    await api.approve({
      ...(overlapping && !freeOnly && { trimEntries: true }),
      start: at(from, draft.start),
      end: at(to, draft.end),
      title: title.trim() || (taskId ? null : draft.label),
      description: notes.trim() || null,
      categoryId: taskId ? null : categoryId || null,
      taskId: taskId || null,
      focus: typedFocus === null ? draft.focus : focus.trim() === '' ? null : Number(focus),
      device: draft.deviceId,
      ...(personIds.length > 0 && { personIds }),
      freeOnly,
    });
  });
  const discard = useClear<undefined>('Discarding time', [draft], () =>
    api.discard({ start: draft.start, end: draft.end, device: draft.deviceId }),
  );
  /** The time is already logged: charge this distraction, and any other, to those entries. */
  const addFocus = useWrite(async () => {
    await api.applyFocus({
      date: zonedParts(new Date(draft.start), timezone).date,
      entryIds: draft.existing.map((e) => e.id),
    });
  });
  const interact = useClear<undefined>('Keeping an interaction', [draft], () =>
    api.interaction({
      start: at(from, draft.start),
      end: at(to, draft.end),
      personIds,
      summary: summary.trim() || null,
      medium: medium === 'Call' ? 'call' : 'text',
    }),
  );
  const busy = approve.isPending || discard.isPending || addFocus.isPending || interact.isPending;
  const overlapping = draft.existing.length > 0;
  const category = choices.categories.find((c) => c.value === categoryId)?.label;

  return (
    <article className={s.card} id={draftKey(draft)}>
      <header className={s.head}>
        <span className={s.avatar}>{draft.label.slice(0, 1).toUpperCase()}</span>
        <div>
          <h3>{draft.label}</h3>
          <span className={s.when}>
            {clock(draft.start)} – {clock(draft.end)}
          </span>
        </div>
        <b>{length(Date.parse(draft.end) - Date.parse(draft.start))}</b>
      </header>
      <div className={s.focus}>
        <span className={s.track}>
          <span style={{ width: `${String(draft.focus)}%` }} />
        </span>
        <small>{draft.focus}% focus</small>
      </div>
      <p className={s.chips}>
        {[
          taskId ? choices.tasks.find((t) => t.value === taskId)?.label : category,
          ...draft.devices,
          draft.mixed && 'several things',
          draft.unmapped && 'not mapped',
        ]
          .filter((chip): chip is string => Boolean(chip))
          .map((chip) => (
            <span key={chip}>{chip}</span>
          ))}
      </p>
      <DistractionChoice
        items={draft.detours}
        range={{ device: draft.deviceId, start: draft.start, end: draft.end }}
      />
      {draft.also.length > 0 && <p>Also open: {draft.also.join(', ')}</p>}
      {rivals.length > 0 && (
        <p className={s.existing}>
          Overlaps{' '}
          {rivals
            .map((r) => `${r.label} on ${r.devices.join()} (${clock(r.start)}–${clock(r.end)})`)
            .join(', ')}
          . Approving this one leaves only the rest of the others to choose from.
        </p>
      )}
      {overlapping && (
        <p className={s.existing}>
          You already have{' '}
          {draft.existing
            .map((e) => `“${e.label}” ${clock(e.start)}–${e.end ? clock(e.end) : 'now'}`)
            .join(', ')}
        </p>
      )}
      {open && (
        <div className={s.form}>
          <TextField
            label="Title"
            value={title}
            maxLength={300}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
          <Select label="Task" value={taskId} options={choices.tasks} onChange={setTaskId} />
          {!taskId && (
            <Select
              label="Category"
              value={categoryId}
              options={choices.categories}
              onChange={setCategoryId}
            />
          )}
          <div className={s.row}>
            <TextField
              label="From"
              type="time"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
              }}
            />
            <TextField
              label="To"
              type="time"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
              }}
            />
            <TextField
              label="Focus %"
              type="number"
              min={0}
              max={100}
              value={focus}
              onChange={(e) => {
                setFocusValue(e.target.value);
              }}
            />
          </div>
          <PeoplePicker value={personIds} onChange={setPersonIds} />
          <TextArea
            label="Notes"
            value={notes}
            maxLength={5000}
            onChange={(e) => {
              setNotes(e.target.value);
            }}
          />
          {offerRule && (
            <label className={s.check}>
              <input
                type="checkbox"
                checked={always}
                onChange={(e) => {
                  setAlways(e.target.checked);
                }}
              />
              Always map {match.value} like this
            </label>
          )}
          <div className={s.actions}>
            <Button
              variant="ghost"
              disabled={from <= clock(draft.start) || from >= clock(draft.end)}
              title="Set From to the time to split at"
              onClick={() => {
                onEdit({ kind: 'split', key: draftKey(draft), at: at(from, draft.start) });
              }}
            >
              Split at From
            </Button>
            {canJoin && (
              <Button
                variant="ghost"
                onClick={() => {
                  onEdit({ kind: 'join', key: draftKey(draft) });
                }}
              >
                Join with next
              </Button>
            )}
          </div>
        </div>
      )}
      {talking && (
        <div className={s.form}>
          <p>
            No time entry is made. These minutes count as a distraction in what you were doing
            around them.
          </p>
          <PeoplePicker value={personIds} onChange={setPersonIds} />
          <Pills label="How" options={['Text', 'Call']} value={medium} onChange={setMedium} small />
          <TextField
            label="What about (optional)"
            value={summary}
            maxLength={5000}
            onChange={(e) => {
              setSummary(e.target.value);
            }}
          />
          <Button
            variant="primary"
            disabled={busy || personIds.length === 0}
            onClick={() => {
              interact.mutate(undefined);
            }}
          >
            Save interaction
          </Button>
        </div>
      )}
      <ErrorNote error={addFocus.error ?? choices.error} />
      <div className={s.actions}>
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => {
            approve.mutate(overlapping);
          }}
        >
          {overlapping ? 'Add in free time' : 'Approve'}
        </Button>
        {overlapping && (
          <Button
            disabled={busy}
            title="Keeps all of this and cuts its time out of your entries"
            onClick={() => {
              approve.mutate(false);
            }}
          >
            Add all, trim my entries
          </Button>
        )}
        {overlapping && (
          <Button
            disabled={busy}
            onClick={() => {
              addFocus.mutate(undefined);
            }}
          >
            Count distractions on my entry
          </Button>
        )}
        <Button
          onClick={() => {
            setTalking(false);
            setOpen(!open);
          }}
        >
          {open ? 'Close' : 'Change'}
        </Button>
        <Button
          aria-expanded={talking}
          onClick={() => {
            setOpen(false);
            setTalking(!talking);
          }}
        >
          Interaction only
        </Button>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => {
            discard.mutate(undefined);
          }}
        >
          Discard
        </Button>
      </div>
    </article>
  );
}
