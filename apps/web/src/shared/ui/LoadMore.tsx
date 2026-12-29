import { useEffect, useRef } from 'react';

/**
 * Put under a long list: calls `onMore` as the reader gets near the end. Nothing shows.
 * `busy` holds it back while a page is on its way, or after one failed.
 */
export function LoadMore({ onMore, busy = false }: { onMore: () => void; busy?: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = end.current;
    if (!element || busy) return;
    // Watching afresh reports right away, so a list too short to scroll keeps filling up.
    const watcher = new IntersectionObserver(
      (entries) => {
        // A busy page can hand over several reports at once; only the last one is current.
        if (entries.at(-1)?.isIntersecting) onMore();
      },
      { rootMargin: '800px' },
    );
    watcher.observe(element);
    return () => {
      watcher.disconnect();
    };
  }, [onMore, busy]);
  return <div ref={end} />;
}
