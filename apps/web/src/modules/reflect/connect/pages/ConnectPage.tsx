import { BarChart3, CalendarDays, Heart, Users } from 'lucide-react';
import { NavLink, Navigate, Route, Routes } from 'react-router';
import { InteractionsPage } from './InteractionsPage';
import { PeoplePage } from './PeoplePage';
import { PersonPage } from './PersonPage';
import { SettingsPage } from './SettingsPage';
import { StatsPage } from './StatsPage';
import s from './connect-pages.module.css';

/** Connect: a sidebar with interactions, people, statistics and the feelings list. */
export function ConnectPage() {
  const link = s.link ?? '';
  return (
    <div className={s.layout}>
      <aside className={s.side}>
        <nav aria-label="Connect">
          <NavLink to="/connect" end className={link}>
            <CalendarDays size={18} />
            Interactions
          </NavLink>
          <NavLink to="/connect/people" className={link}>
            <Users size={18} />
            People
          </NavLink>
          <NavLink to="/connect/stats" className={link}>
            <BarChart3 size={18} />
            Statistics
          </NavLink>
          <NavLink to="/connect/feelings" className={link}>
            <Heart size={18} />
            Feelings
          </NavLink>
        </nav>
      </aside>
      <div className={s.content}>
        <Routes>
          <Route index element={<InteractionsPage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="people/:id" element={<PersonPage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="feelings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/connect" replace />} />
        </Routes>
      </div>
    </div>
  );
}
