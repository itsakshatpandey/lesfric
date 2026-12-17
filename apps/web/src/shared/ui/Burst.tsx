import type { CSSProperties } from 'react';
import s from './ui.module.css';

const colors = ['#9cc23c', '#161616', '#e8913a', '#c78ae6', '#cfe38a', '#f29b84'];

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
