import { Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { PendingPhotos, Photos, useAttachPhotos } from '../../album';
import { todayIn, zonedInstant, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextArea, TextField } from '../../../../shared/ui/Field';
import type { Interaction, TrackedEntry } from '../api/connect-api';
import { clock, duration, nameList, parseClock } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import {
  useCreateInteraction,
  useInteractionSaver,
  usePeople,
  useTrackedEntries,
  useUpdateInteraction,
  useMediums,
} from '../hooks/queries';
import { InteractionFields, type InteractionDetails } from './InteractionFields';
import { InteractionView } from './InteractionView';
import { PeoplePicker } from './PeoplePicker';
import s from './connect.module.css';

export type InteractionDialogMode =
  | {
      kind: 'create';
      date: string;
      start?: Date;
      end?: Date;
      allDay?: boolean;
      personIds?: string[];
    }
  | { kind: 'edit'; interaction: Interaction };

/** Allows for times typed to the minute against entries that start and end on a second. */
const SLACK_MS = 60_000;

/**
 * Records a standalone interaction, or shows one: an existing interaction opens read-only,
 * with everything about it, and Edit turns the view into the form.
 */
export function InteractionDialog({
  mode,
  onClose,
}: {
  mode: InteractionDialogMode;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(mode.kind !== 'edit');
  if (mode.kind === 'edit' && !editing) {
    return (
      <InteractionView
        interaction={mode.interaction}
        onClose={onClose}
        onEdit={() => {
          setEditing(true);
        }}
      />
    );
  }
  return <InteractionForm mode={mode} onClose={onClose} />;
}

/** Records or edits a standalone interaction, and links it to the time tracker if wanted. */
function InteractionForm({ mode, onClose }: { mode: InteractionDialogMode; onClose: () => void }) {
  const mediums = useMediums();
  const { timezone } = useConnectDeps();
  const people = usePeople();
  const create = useCreateInteraction();
  const update = useUpdateInteraction();
  const saver = useInteractionSaver();
  const current = mode.kind === 'edit' ? mode.interaction : null;

  const [openedAt] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  const [initial] = useState(() => {
    const today = todayIn(timezone);
    if (mode.kind === 'edit') {
      const i = mode.interaction;
      if (i.start && i.end) {
        return {
          allDay: false,
          from: zonedParts(new Date(i.start), timezone),
          to: zonedParts(new Date(i.end), timezone),
        };
      }
      const date = i.date ?? today;
      return { allDay: true, from: { date, minutes: 540 }, to: { date, minutes: 570 } };
    }
    if (mode.allDay) {
      const date = mode.date;
      return { allDay: true, from: { date, minutes: 540 }, to: { date, minutes: 570 } };
    }
    if (mode.start && mode.end) {
      return {
        allDay: false,
        from: zonedParts(mode.start, timezone),
        to: zonedParts(mode.end, timezone),
      };
    }
    // The last half hour today; 9:00–9:30 on any other day.
    if (mode.date === today) {
      return {
        allDay: false,
        from: zonedParts(new Date(openedAt - 30 * 60_000), timezone),
        to: zonedParts(new Date(openedAt), timezone),
      };
    }
    return {
      allDay: false,
      from: { date: mode.date, minutes: 540 },
      to: { date: mode.date, minutes: 570 },
    };
  });

  const [personIds, setPersonIds] = useState(
    current?.personIds ?? (mode.kind === 'create' ? (mode.personIds ?? []) : []),
  );
  const [allDay, setAllDay] = useState(initial.allDay);
  const [startDate, setStartDate] = useState(initial.from.date);
  const [startTime, setStartTime] = useState(clock(initial.from.minutes));
  const [endDate, setEndDate] = useState(initial.to.date);
  const [endTime, setEndTime] = useState(clock(initial.to.minutes));
  const [summary, setSummary] = useState(current?.summary ?? '');
  const [details, setDetails] = useState<InteractionDetails>({
    medium: current?.medium ?? null,
    initiatedBy: current?.initiatedBy ?? [],
    topic: current?.topic ?? null,
    reason: current?.reason ?? null,
  });
  const [keepLink, setKeepLink] = useState(true);
  const [linkTo, setLinkTo] = useState<string | null>(null);
  const [alsoTrack, setAlsoTrack] = useState(false);
  const [entryTitle, setEntryTitle] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const attach = useAttachPhotos('interaction');
  const [pictures, setPictures] = useState<File[]>([]);
  // Set once a new interaction is saved, so that trying a failed picture again doesn't make a second one.
  const [createdId, setCreatedId] = useState<string | null>(null);

  function instant(date: string, time: string): Date | null {
    const minutes = parseClock(time);
    return minutes === null ? null : zonedInstant(date, minutes, timezone);
  }
  const startAt = instant(startDate, startTime);
  const endAt = instant(endDate, endTime);
  const valid = !allDay && startAt !== null && endAt !== null && endAt > startAt;

  const linked = current?.timeEntry ?? null;
  const offering = valid && !linked;
  const tracked = useTrackedEntries(startDate, offering ? endDate : startDate, offering);
  const overlapping =
    offering && tracked.data
      ? tracked.data.filter(
          (e) =>
            Date.parse(e.start) < endAt.getTime() &&
            (e.end ? Date.parse(e.end) : openedAt + SLACK_MS) > startAt.getTime(),
        )
      : null;
  const only = overlapping?.length === 1 ? overlapping[0] : undefined;
  // Linking is offered when one entry holds the whole interaction, not a row of them.
  const container =
    only &&
    valid &&
    Date.parse(only.start) <= startAt.getTime() + SLACK_MS &&
    (only.end ? Date.parse(only.end) : openedAt) >= endAt.getTime() - SLACK_MS
      ? only
      : undefined;
  const free = overlapping?.length === 0;

  const names = personIds.flatMap((id) => people.data?.find((p) => p.id === id)?.name ?? []);
  const suggestedTitle = `${mediums.label(details.medium) ?? 'Time'} with ${nameList(names)}`;
  const span = (e: TrackedEntry) =>
    `${clock(zonedParts(new Date(e.start), timezone).minutes)} – ${
      e.end ? clock(zonedParts(new Date(e.end), timezone).minutes) : 'now'
    }`;

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    setProblem(null);
    if (personIds.length === 0) {
      setProblem('Choose who this was with');
      return;
    }
    if (!allDay && (!startAt || !endAt)) {
      setProblem('Write times like 9:30 or 18:05');
      return;
    }
    if (!allDay && !valid) {
      setProblem('The end has to be after the start');
      return;
    }
    const when = allDay
      ? { date: startDate, start: null, end: null }
      : { date: null, start: startAt?.toISOString() ?? null, end: endAt?.toISOString() ?? null };
    // The time entry was dealt with when it was first saved.
    const link = createdId
      ? {}
      : container && linkTo === container.id
        ? { timeEntryId: container.id }
        : free && alsoTrack
          ? { newTimeEntry: { title: (entryTitle ?? '').trim() || suggestedTitle } }
          : linked && !keepLink
            ? { timeEntryId: null }
            : {};
    const fields = {
      personIds,
      ...when,
      summary: summary.trim() || null,
      medium: details.medium,
      // Someone taken off the interaction can't be left as having started it.
      initiatedBy: details.initiatedBy.filter((id) => id === 'me' || personIds.includes(id)),
      topic: details.topic,
      reason: details.reason,
      ...link,
    };
    if (current) saver.edit(current.id, fields);
    else if (pictures.length === 0 && !createdId) saver.add(fields);
    else {
      void createWithPictures(fields);
      return;
    }
    onClose();
  }

  async function createWithPictures(fields: Parameters<typeof create.mutateAsync>[0]) {
    try {
      let id = createdId;
      if (id) await update.mutateAsync({ id, patch: fields });
      else {
        id = (await create.mutateAsync(fields)).id;
        setCreatedId(id);
      }
      if (pictures.length > 0) {
        await attach.mutateAsync({
          targetId: id,
          files: pictures,
          onAdded: (file) => {
            setPictures((now) => now.filter((f) => f !== file));
          },
        });
      }
      onClose();
    } catch {
      // The dialog stays open and shows the error from the mutation that failed.
    }
  }

  function onDelete() {
    if (!current) return;
    if (!confirmingDelete) setConfirmingDelete(true);
    else {
      saver.remove(current.id);
      onClose();
    }
  }

  const pending = create.isPending || update.isPending || attach.isPending;

  return (
    <Dialog title={current ? 'Edit interaction' : 'New interaction'} onClose={onClose}>
      <form className={s.form} onSubmit={submit}>
        <PeoplePicker value={personIds} onChange={setPersonIds} />
        <label className={s.check}>
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => {
              setAllDay(e.target.checked);
            }}
          />
          <span>
            Here and there
            <small>Small things with no time of their own, like sharing reels</small>
          </span>
        </label>
        {allDay ? (
          <DateField label="On" required value={startDate} onChange={setStartDate} />
        ) : (
          <>
            <div className={s.when}>
              <DateField
                label="From"
                required
                value={startDate}
                onChange={(next) => {
                  if (endDate === startDate) setEndDate(next);
                  setStartDate(next);
                }}
              />
              <TextField
                label="At"
                required
                placeholder="09:00"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                }}
              />
            </div>
            <div className={s.when}>
              <DateField label="Till" required value={endDate} onChange={setEndDate} />
              <TextField
                label="At"
                required
                placeholder="09:30"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                }}
              />
            </div>
            {valid && <p className={s.note}>{duration(endAt.getTime() - startAt.getTime())}</p>}
          </>
        )}
        <TextArea
          label="Summary (optional)"
          maxLength={5000}
          placeholder="What happened, what you talked about…"
          value={summary}
          onChange={(e) => {
            setSummary(e.target.value);
          }}
        />
        <InteractionFields personIds={personIds} value={details} onChange={setDetails} />

        {linked && !allDay && (
          <label className={s.check}>
            <input
              type="checkbox"
              checked={keepLink}
              onChange={(e) => {
                setKeepLink(e.target.checked);
              }}
            />
            <span>
              Linked to “{linked.label}”<small>Untick to unlink it from that time entry</small>
            </span>
          </label>
        )}
        {container && (
          <label className={s.check} data-testid="link-entry">
            <input
              type="checkbox"
              checked={linkTo === container.id}
              onChange={(e) => {
                setLinkTo(e.target.checked ? container.id : null);
              }}
            />
            <span>
              Connect to “{container.title ?? container.task?.name ?? 'your running timer'}”
              <small>You were already tracking this time · {span(container)}</small>
            </span>
          </label>
        )}
        {free && (
          <>
            <label className={s.check} data-testid="also-track">
              <input
                type="checkbox"
                checked={alsoTrack}
                onChange={(e) => {
                  setAlsoTrack(e.target.checked);
                }}
              />
              <span>
                Also create a time entry
                <small>Nothing is tracked at this time yet</small>
              </span>
            </label>
            {alsoTrack && (
              <TextField
                label="Time entry title"
                maxLength={300}
                placeholder={suggestedTitle}
                value={entryTitle ?? ''}
                onChange={(e) => {
                  setEntryTitle(e.target.value);
                }}
              />
            )}
          </>
        )}

        {problem && (
          <p className={s.problem} role="alert">
            {problem}
          </p>
        )}
        {current ? (
          <Photos kind="interaction" targetId={current.id} plain />
        ) : (
          <PendingPhotos files={pictures} onChange={setPictures} />
        )}
        <ErrorNote error={create.error ?? update.error ?? attach.error} />
        {current && (
          <Button
            variant={confirmingDelete ? 'danger' : 'ghost'}
            disabled={pending}
            onClick={onDelete}
          >
            <Trash2 size={16} />
            {confirmingDelete ? 'Click again to delete for good' : 'Delete interaction'}
          </Button>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={pending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
