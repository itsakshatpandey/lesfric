import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import { currentTheme } from '../../../../shared/lib/theme';
import s from '../pages/connect-pages.module.css';

// The editor is large, so it is only fetched once a page with notes is opened.
const MarkdownEditor = lazy(() => import('../../../../shared/ui/markdown-editor/MarkdownEditor'));

function useDark() {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setTheme(currentTheme());
    });
    observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => {
      observer.disconnect();
    };
  }, []);
  return theme === 'dark';
}

interface Props {
  title: string;
  value: string;
  onSave: (value: string) => Promise<unknown>;
  /** Whether a long text scrolls in a box of its own, where there is more on the page. */
  boxed?: boolean;
  /** Extra buttons, given the current text and a way to replace it. */
  tools?: (replace: (text: string) => void, text: string) => ReactNode;
}

/** A markdown document written in place with the block editor, saved as you type. */
export function DocumentEditor({ title, value, onSave, tools, boxed }: Props) {
  const dark = useDark();
  const [shown, setShown] = useState({ text: value, generation: 0 });
  const [text, setText] = useState(value);
  const [state, setState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [error, setError] = useState<Error | null>(null);
  const box = useRef({
    latest: value,
    pending: null as string | null,
    timer: 0,
    busy: Promise.resolve(),
  });
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });

  // One save at a time, always of the newest text.
  const flush = useCallback(() => {
    const it = box.current;
    window.clearTimeout(it.timer);
    it.busy = it.busy.then(async () => {
      const next = it.pending;
      if (next === null) return;
      it.pending = null;
      try {
        await save.current(next);
        setError(null);
        // More may have been typed while that was on its way.
        setState(box.current.latest === next ? 'saved' : 'saving');
      } catch (e) {
        it.pending ??= next;
        setError(e as Error);
        setState('error');
      }
    });
  }, []);

  const change = (next: string) => {
    const it = box.current;
    it.latest = next;
    it.pending = next;
    setText(next);
    setState('saving');
    window.clearTimeout(it.timer);
    it.timer = window.setTimeout(flush, 900);
  };

  // Changed somewhere else, or fetched afresh, with nothing of ours waiting: show that.
  useEffect(() => {
    const it = box.current;
    if (value === it.latest || it.pending !== null) return;
    it.latest = value;
    setText(value);
    setShown((v) => ({ text: value, generation: v.generation + 1 }));
  }, [value]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (box.current.pending !== null) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      flush();
    };
  }, [flush]);

  return (
    <section className={`${s.panel ?? ''} rise`} data-testid="document">
      <header>
        <h3>{title}</h3>
        <span className={s.muted} role="status">
          {state === 'saving' ? 'Saving…' : state === 'error' ? 'Not saved' : 'Saved'}
        </span>
      </header>
      {tools?.((next) => {
        change(next);
        setShown((v) => ({ text: next, generation: v.generation + 1 }));
      }, text)}
      <ErrorNote error={error} />
      <div
        className={boxed ? s.document : undefined}
        onKeyDown={(e) => {
          if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            flush();
          }
        }}
      >
        <Suspense fallback={<p className={s.muted}>Loading the editor…</p>}>
          <MarkdownEditor
            key={shown.generation}
            markdown={shown.text}
            dark={dark}
            onChange={change}
          />
        </Suspense>
      </div>
    </section>
  );
}
