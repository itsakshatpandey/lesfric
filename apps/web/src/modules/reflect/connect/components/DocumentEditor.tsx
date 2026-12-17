import { Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../../shared/ui/Button';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { Markdown } from '../../../../shared/ui/Markdown';
import s from '../pages/connect-pages.module.css';

interface Props {
  title: string;
  value: string;
  empty: string;
  saving: boolean;
  error: Error | null;
  onSave: (value: string, done: () => void) => void;
  /** Extra buttons while editing, given a way to replace the draft. */
  tools?: (replace: (text: string) => void, draft: string) => ReactNode;
}

/** A markdown document that reads as a page and turns into a text box to edit. */
export function DocumentEditor({ title, value, empty, saving, error, onSave, tools }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  function save() {
    if (draft === null || saving) return;
    onSave(draft, () => {
      setDraft(null);
    });
  }

  return (
    <section className={`${s.panel ?? ''} rise`} data-testid="document">
      <header>
        <h3>{title}</h3>
        {draft === null && (
          <Button
            onClick={() => {
              setDraft(value);
            }}
          >
            <Pencil size={15} />
            Edit
          </Button>
        )}
      </header>
      {draft === null ? (
        value.trim() ? (
          <Markdown source={value} />
        ) : (
          <p className={s.muted}>{empty}</p>
        )
      ) : (
        <>
          <textarea
            className={s.editor}
            value={draft}
            autoFocus
            maxLength={50000}
            aria-label={title}
            placeholder="Write in markdown: ## headings, - lists, - [ ] checkboxes, **bold**…"
            onChange={(e) => {
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                save();
              }
            }}
          />
          <ErrorNote error={error} />
          <div className={s.editorActions}>
            {tools?.((text) => {
              setDraft(text);
            }, draft)}
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" disabled={saving} onClick={save}>
              Save
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
