import { PencilLine } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { TextField } from '../../../../shared/ui/Field';
import type { DayMark } from '../api/capture-api';
import { useDayMark, useSaveDayMark } from '../hooks/queries';
import s from './day-mark.module.css';
import form from './feelings.module.css';

/** What the day is called and how it went, under its name. */
export function DayMarkLine({ date }: { date: string }) {
  const marks = useDayMark(date);
  const [open, setOpen] = useState(false);
  if (!marks.data) return null;
  const mark = marks.data.find((m) => m.date === date);
  return (
    <>
      <button
        type="button"
        className={s.line}
        onClick={() => {
          setOpen(true);
        }}
      >
        {mark?.title && <span>{mark.title}</span>}
        {mark?.rating != null && (
          <b title={mark.oldScale ? 'Rated on your earlier scale' : undefined}>
            {mark.rating}/10{mark.oldScale ? ' (old scale)' : ''}
          </b>
        )}
        {!mark && <span>Name and rate the day</span>}
        <PencilLine size={14} />
      </button>
      {open && (
        <DayMarkDialog
          date={date}
          mark={mark}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function DayMarkDialog({
  date,
  mark,
  onClose,
}: {
  date: string;
  mark: DayMark | undefined;
  onClose: () => void;
}) {
  const save = useSaveDayMark();
  const [title, setTitle] = useState(mark?.title ?? '');
  const [rating, setRating] = useState(mark?.rating?.toString() ?? '');

  function submit(e: SyntheticEvent) {
    e.preventDefault();
    save.mutate(
      { date, title: title.trim() || null, rating: rating === '' ? null : Number(rating) },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog title="The day" onClose={onClose}>
      <form className={form.form} onSubmit={submit}>
        <TextField
          label="Title"
          autoFocus
          maxLength={300}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
        <TextField
          label="Rating out of 10"
          type="number"
          min={0}
          max={10}
          step="any"
          value={rating}
          onChange={(e) => {
            setRating(e.target.value);
          }}
        />
        <ErrorNote error={save.error} />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
