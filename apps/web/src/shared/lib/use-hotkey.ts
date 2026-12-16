import { useEffect } from 'react';

/** Calls `handler` when `key` is pressed outside of form fields and dialogs. */
export function useHotkey(key: string, handler: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== key || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement;
      if (
        target.closest('input, textarea, select, dialog') ||
        document.querySelector('dialog[open]')
      )
        return;
      e.preventDefault();
      handler();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [key, handler]);
}
