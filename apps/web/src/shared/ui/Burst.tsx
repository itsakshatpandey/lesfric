import type { CSSProperties } from 'react';
import s from './ui.module.css';

const colors = ['#111111', '#4a4a4a', '#8b8e94', '#2b2b2b', '#b9bcc1', '#6b6d72'];

/** A one-off ring of sparks. Mount it with a fresh `key` to play it again. */
export function Burst() {
  return (
    <span className={s.burst} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <i
          key={i}
          style={
            {
              '--a': `${String(i * 36 + (i % 2) * 12)}deg`,
              '--d': `${String(22 + (i % 3) * 7)}px`,
              '--c': colors[i % colors.length],
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}
