import type { CSSProperties } from 'react';
import s from '../reach.module.css';

/** The company's first letter on a colour that stays the same for it. */
export function Monogram({ name }: { name: string }) {
  let hue = 0;
  for (const c of name) hue = (hue * 31 + (c.codePointAt(0) ?? 0)) % 360;
  return (
    <span className={s.monogram} style={{ '--h': String(hue) } as CSSProperties} aria-hidden="true">
      {/[\p{L}\p{N}]/u.exec(name)?.[0].toUpperCase() ?? '?'}
    </span>
  );
}
