import { NavLink } from 'react-router';
import s from './commit-tabs.module.css';

const tabs = [
  { to: '/goals', label: 'Goals' },
  { to: '/commit/focus', label: 'Focus now' },
  { to: '/commit/calendar', label: 'Calendar' },
  { to: '/commit/tasks', label: 'No goal' },
  { to: '/commit/stats', label: 'Stats' },
];

export function CommitTabs() {
  return (
    <nav className={s.tabs} aria-label="Commit">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end className={s.tab ?? ''}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
