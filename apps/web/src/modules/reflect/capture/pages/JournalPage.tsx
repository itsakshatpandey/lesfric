import { Pencil, PenLine } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { shortDate, todayIn } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { LoadMore } from '../../../../shared/ui/LoadMore';
import { Markdown } from '../../../../shared/ui/Markdown';
import { DayTextDialog } from '../components/DayTextDialog';
import { useCaptureDeps } from '../hooks/capture-context';
import {
  useCategoryOptions,
  useDeleteJournal,
  useJournalPages,
  useSavedJournal,
  useWriteJournal,
} from '../hooks/queries';
import s from './capture-page.module.css';
import f from '../components/feelings.module.css';

/** What the user wrote under each Chronicle category, one page per day. */
export function JournalPage() {
  const { timezone } = useCaptureDeps();
  const categories = useCategoryOptions();
  const [chosen, setChosen] = useState('');
  const [writing, setWriting] = useState<string | null>(null);
  const all = categories.data ?? [];
  const active = all.filter((c) => !c.archived);
  const category = all.find((c) => c.id === chosen) ?? active[0] ?? all[0];
  const pages = useJournalPages(category?.id ?? '');
  const write = useWriteJournal();
  const remove = useDeleteJournal();
  const today = todayIn(timezone);
  const useSaved = (date: string) => useSavedJournal(category?.id ?? '', date);

  return (
    <>
      <div className={`${s.head ?? ''} rise`}>
        <h1 className={s.title}>Journal</h1>
        {category && (
          <Button
            variant="primary"
            disabled={!pages.data}
            onClick={() => {
              setWriting(today);
            }}
          >
            <PenLine size={16} />
            Write
          </Button>
        )}
      </div>
      <ErrorNote error={categories.error ?? pages.error} />
      {categories.data?.length === 0 && (
        <p className={`${s.panel ?? ''} ${s.muted ?? ''} rise`}>
          <span>
            A journal page belongs to a category, and you don’t have any yet.{' '}
            <Link to="/chronicle/categories" className={s.inline}>
              Create one in Chronicle
            </Link>
          </span>
        </p>
      )}
      <div className={f.chips} role="group" aria-label="Category">
        {all.map((c) => (
          <button
            key={c.id}
            type="button"
            className={f.chip}
            aria-pressed={c.id === category?.id}
            style={{ '--color': c.color } as CSSProperties}
            onClick={() => {
              setChosen(c.id);
            }}
          >
            <i />
            {c.name}
            {c.archived && ' (archived)'}
          </button>
        ))}
      </div>
      {category &&
        pages.data?.map((page) => (
          <article key={page.id} className={`${s.panel ?? ''} rise`}>
            <header>
              <h3>{page.date === today ? 'Today' : shortDate(page.date, today)}</h3>
              <Button
                icon
                variant="ghost"
                aria-label={`Edit ${page.date}`}
                onClick={() => {
                  setWriting(page.date);
                }}
              >
                <Pencil size={16} />
              </Button>
            </header>
            <Markdown source={page.body} />
          </article>
        ))}
      {category && pages.hasMore && <LoadMore onMore={pages.more} busy={pages.busy} />}
      {category && pages.data?.length === 0 && (
        <p className={`${s.panel ?? ''} ${s.muted ?? ''} rise`}>
          Nothing written under {category.name} yet.
        </p>
      )}
      {writing && category && pages.data && (
        <DayTextDialog
          title={`${category.name} journal`}
          label="Journal"
          placeholder="How did it go? Markdown works here."
          useSaved={useSaved}
          date={writing}
          onSave={(date, text) => write.mutateAsync({ categoryId: category.id, date, text })}
          onDelete={(date) => remove.mutateAsync({ categoryId: category.id, date })}
          onClose={() => {
            setWriting(null);
          }}
        />
      )}
    </>
  );
}
