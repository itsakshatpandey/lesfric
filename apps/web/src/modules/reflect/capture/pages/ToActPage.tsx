import { ListPlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { useUnsaved } from '../../../../shared/lib/saving';
import type { Thought } from '../api/capture-api';
import { ThoughtCheck } from '../components/ThoughtCheck';
import { ThoughtDialog } from '../components/ThoughtDialog';
import { useCaptureDeps } from '../hooks/capture-context';
import { useThoughts, useThoughtToTask } from '../hooks/queries';
import marks from '../components/impressions.module.css';
import s from './capture-page.module.css';

function Row({ thought, open }: { thought: Thought; open: (t: Thought) => void }) {
  const { timezone } = useCaptureDeps();
  const toTask = useThoughtToTask();
  const unsaved = useUnsaved();
  const date = zonedParts(new Date(thought.at), timezone).date;
  return (
    <li {...unsaved(thought.id)} className={marks.line} data-testid="to-act">
      <ThoughtCheck thought={thought} />
      <div className={thought.doneAt ? marks.done : undefined}>
        <button
          type="button"
          className={marks.impression}
          onClick={() => {
            open(thought);
          }}
        >
          <small>{shortDate(date, todayIn(timezone))}</small>
          <p>{thought.text}</p>
        </button>
        <ErrorNote error={toTask.error} />
      </div>
      {thought.taskId ? (
        <Link to="/commit/tasks">Task</Link>
      ) : (
        !thought.doneAt && (
          <Button
            variant="ghost"
            disabled={toTask.isPending}
            title="Make it a task, to track time on it"
            onClick={() => {
              toTask.mutate(thought);
            }}
          >
            <ListPlus size={16} />
            Task
          </Button>
        )
      )}
    </li>
  );
}

/** The thoughts marked as something to do, open ones first. */
export function ToActPage() {
  const thoughts = useThoughts({ actionable: 'true' });
  const [editing, setEditing] = useState<Thought | null>(null);
  const [adding, setAdding] = useState(false);
  const all = thoughts.data ?? [];
  const open = all.filter((t) => !t.doneAt);
  const done = all.filter((t) => t.doneAt);
  const list = (items: Thought[]) => (
    <ul className={marks.impressions}>
      {items.map((t) => (
        <Row key={t.id} thought={t} open={setEditing} />
      ))}
    </ul>
  );
  return (
    <>
      <div className={`${s.head ?? ''} rise`}>
        <h1 className={s.title}>To act on</h1>
        <Button
          variant="primary"
          onClick={() => {
            setAdding(true);
          }}
        >
          <Plus size={16} />
          Thought
        </Button>
      </div>
      <ErrorNote error={thoughts.error} />
      <section className={`${s.panel ?? ''} rise`}>
        {open.length > 0 ? (
          list(open)
        ) : (
          <p className={marks.muted}>
            {thoughts.data ? 'Nothing waiting. Mark a thought to act on and it shows up here.' : ''}
          </p>
        )}
      </section>
      {done.length > 0 && (
        <details className={`${s.panel ?? ''} rise`}>
          <summary>Done ({done.length})</summary>
          {list(done)}
        </details>
      )}
      {editing && (
        <ThoughtDialog
          thought={editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
      {adding && (
        <ThoughtDialog
          actionable
          onClose={() => {
            setAdding(false);
          }}
        />
      )}
    </>
  );
}
