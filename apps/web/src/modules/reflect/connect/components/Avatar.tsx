import type { CSSProperties } from 'react';
import { initials } from '../domain/format';
import s from './connect.module.css';

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  return (
    <span
      className={s.avatar}
      style={{ '--size': `${String(size)}px` } as CSSProperties}
      title={name}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/** Up to three overlapping avatars. */
export function Avatars({ names, size = 26 }: { names: string[]; size?: number }) {
  return (
    <span className={s.avatars} style={{ '--size': `${String(size)}px` } as CSSProperties}>
      {names.slice(0, 3).map((name, i) => (
        <Avatar key={`${name}-${String(i)}`} name={name} size={size} />
      ))}
    </span>
  );
}
