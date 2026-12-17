import { ChevronLeft, ChevronRight, Plus, Tags } from 'lucide-react';
import { useEffect, useState } from 'react';
import { addDays, todayIn, zonedInstant } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { DateField } from '../../../../shared/ui/DateField';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Pills } from '../../../../shared/ui/Pills';
import type { Entry } from '../api/chronicle-api';
import { CategoriesDialog } from '../components/CategoriesDialog';
import { DayTimeline } from '../components/DayTimeline';
import { EntryDialog, type EntryDialogMode } from '../components/EntryDialog';
import { History } from '../components/History';
import { duration, entryLabel } from '../domain/entries';
import { useChronicleDeps } from '../hooks/chronicle-context';
import {
  useCategories,
  useDeleteEntry,
  useEntries,
  useNow,
  useResolveOverlaps,
  useStartTimer,
  useUndoResolve,
} from '../hooks/queries';
import s from './chronicle.module.css';

const views = ['day', 'history'] as const;
type View = (typeof views)[number];

const TOAST_MS = 9000;

export function ChroniclePage() {
  const { timezone } = useChronicleDeps();
  const now = useNow(30_000);
  const today = todayIn(timezone);
  const [view, setView] = useState<View>('day');
  const [date, setDate] = useState(today);
  const [form, setForm] = useState<EntryDialogMode | null>(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; undoId: string | null } | null>(null);

  const categories = useCategories();
  const day = useEntries(date, date);
  const history = useEntries(addDays(today, -29), today);
  const start = useStartTimer();
  const remove = useDeleteEntry();
  const resolve = useResolveOverlaps();
  const undo = useUndoResolve();

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => {
      setToast(null);
    }, TOAST_MS);
    return () => {
      clearTimeout(id);
    };
  }, [toast]);

  const dayStart = zonedInstant(date, 0, timezone).getTime();
  const dayEnd = zonedInstant(addDays(date, 1), 0, timezone).getTime();
  const dayEntries = day.data ?? [];
  const dayTotal = dayEntries.reduce((sum, e) => {
    const from = Math.max(Date.parse(e.start), dayStart);
    const to = Math.min(e.end ? Date.parse(e.end) : now, dayEnd);
    return sum + Math.max(0, to - from);
  }, 0);

  function newEntry() {
    // The last half hour today; 9:00–10:00 on any other day.
    const end =
      date === today
        ? new Date(Math.floor(now / 60_000) * 60_000)
        : zonedInstant(date, 600, timezone);
    const startAt =
      date === today ? new Date(end.getTime() - 30 * 60_000) : zonedInstant(date, 540, timezone);
    setForm({ kind: 'create', start: startAt, end });
  }

  function continueEntry(entry: Entry) {
    start.mutate({
      title: entry.title,
      ...(entry.task && entry.task.status !== 'completed' && entry.task.status !== 'cancelled'
        ? { taskId: entry.task.id }
        : {
            title: entry.title ?? entryLabel(entry),
            categoryId: entry.task ? null : entry.categoryId,
          }),
    });
  }

  function keep(entry: Entry) {
    resolve.mutate(entry.id, {
      onSuccess: (result) => {
        const parts = [
          result.trimmed && `${String(result.trimmed)} trimmed`,
          result.split && `${String(result.split)} split`,
          result.deleted && `${String(result.deleted)} removed`,
        ].filter(Boolean);
        setToast({
          text:
            parts.length > 0
              ? `Overlap fixed: ${parts.join(', ')}`
              : 'Nothing overlaps it any more',
          undoId: result.undoId,
        });
      },
    });
  }

  const closeDelete = () => {
    remove.reset();
    setDeleting(null);
  };

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div className="rise">
          <span className="label">Chronicle</span>
          <h1 className={s.title}>Where the time went</h1>
        </div>
        <div className={s.actions}>
          <Pills label="View" options={views} value={view} onChange={setView} />
          <Button
            icon
            aria-label="Categories"
            title="Categories"
            onClick={() => {
              setCategoriesOpen(true);
            }}
          >
            <Tags size={17} />
          </Button>
          <Button variant="primary" onClick={newEntry}>
            <Plus size={17} />
            Entry
          </Button>
        </div>
      </header>

      <ErrorNote error={day.error ?? history.error ?? start.error ?? resolve.error ?? undo.error} />

      {view === 'day' ? (
        <>
          <div className={s.dayBar}>
            <Button
              icon
              aria-label="Previous day"
              onClick={() => {
                setDate(addDays(date, -1));
              }}
            >
              <ChevronLeft size={18} />
            </Button>
            <div className={s.date}>
              <DateField label="Day" required value={date} onChange={setDate} />
            </div>
            <Button
              icon
              aria-label="Next day"
              disabled={date >= today}
              onClick={() => {
                setDate(addDays(date, 1));
              }}
            >
              <ChevronRight size={18} />
            </Button>
            <div className={s.total}>
              <b className="mono" data-testid="day-total">
                {duration(dayTotal)}
              </b>
              <span>tracked</span>
            </div>
          </div>
          {dayEntries.some((e) => e.overlaps) && (
            <p className={s.hint}>
              Some entries cover the same time. Open History and choose “Keep this one” to fix that.
            </p>
          )}
          <DayTimeline
            date={date}
            today={today}
            entries={dayEntries}
            categories={categories.data ?? []}
            now={now}
            onCreate={(from, to) => {
              setForm({ kind: 'create', start: from, end: to });
            }}
            onOpen={(entry) => {
              setForm({ kind: 'edit', entry });
            }}
          />
        </>
      ) : (
        history.data && (
          <History
            entries={history.data}
            categories={categories.data ?? []}
            today={today}
            now={now}
            onEdit={(entry) => {
              setForm({ kind: 'edit', entry });
            }}
            onContinue={continueEntry}
            onKeep={keep}
            onDelete={setDeleting}
          />
        )
      )}

      {form && (
        <EntryDialog
          mode={form}
          onClose={() => {
            setForm(null);
          }}
        />
      )}
      {categoriesOpen && (
        <CategoriesDialog
          onClose={() => {
            setCategoriesOpen(false);
          }}
        />
      )}
      {deleting && (
        <Dialog title={`Delete “${entryLabel(deleting)}”`} onClose={closeDelete}>
          <p>This time entry will be removed. This can’t be undone.</p>
          <ErrorNote error={remove.error} />
          <DialogActions>
            <Button onClick={closeDelete}>Cancel</Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(deleting.id, { onSuccess: closeDelete });
              }}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {toast && (
        <div className={s.toast} role="status">
          <span>{toast.text}</span>
          {toast.undoId && (
            <Button
              disabled={undo.isPending}
              onClick={() => {
                const id = toast.undoId;
                setToast(null);
                if (id) undo.mutate(id);
              }}
            >
              Undo
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
