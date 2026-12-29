import { BarChart3, CalendarDays, FileText, TrendingUp, Users } from 'lucide-react';
import { NavLink, Navigate, Route, Routes } from 'react-router';
import { RankingPage } from '../../../stats';
import { InteractionsPage } from './InteractionsPage';
import { PeoplePage } from './PeoplePage';
import { PersonPage } from './PersonPage';
import { StatsPage } from './StatsPage';
import { TemplatePage } from './TemplatePage';
import s from './connect-pages.module.css';

/** Connect: a sidebar with interactions, people, statistics and the notes template. */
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
          <NavLink to="/connect/ranking" className={link}>
            <TrendingUp size={18} />
            Mood ranking
          </NavLink>
          <NavLink to="/connect/template" className={link}>
            <FileText size={18} />
            Template
          </NavLink>
        </nav>
      </aside>
      <div className={s.content}>
        <Routes>
          <Route index element={<InteractionsPage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="people/:id" element={<PersonPage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="ranking" element={<RankingPage />} />
          <Route path="template" element={<TemplatePage />} />
          <Route path="*" element={<Navigate to="/connect" replace />} />
        </Routes>
      </div>
    </div>
  );
}
