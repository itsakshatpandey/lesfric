import type { ReactNode } from 'react';
import { useCountUp } from '../../../../shared/lib/use-count-up';
import s from '../pages/goals.module.css';

/** One number in a page's overview panel. */
export function Stat({ value, label, icon }: { value: number; label: string; icon: ReactNode }) {
  const shown = useCountUp(value);
  return (
    <div className={s.stat}>
      <span className={s.statIcon} aria-hidden="true">
        {icon}
      </span>
      <b className="mono">{shown}</b>
      <span>{label}</span>
    </div>
  );
}
