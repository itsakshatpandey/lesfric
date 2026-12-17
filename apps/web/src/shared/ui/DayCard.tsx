import type { ReactNode } from 'react';
import s from './day-card.module.css';

/** One block of the Reflect day page: a heading, an optional action and its content. */
export function DayCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className={s.card} aria-label={title}>
      <header className={s.head}>
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

export const dayStyles = s;
