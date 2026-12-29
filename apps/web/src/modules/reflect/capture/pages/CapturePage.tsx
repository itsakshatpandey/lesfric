import {
  BookOpen,
  Heart,
  ListTodo,
  MessageSquare,
  Palette,
  SquareCheck,
  Star,
  TrendingUp,
} from 'lucide-react';
import { NavLink, Navigate, Route, Routes } from 'react-router';
import { EventPage } from './EventPage';
import { EventsPage } from './EventsPage';
import { FeelingCategoriesPage } from './FeelingCategoriesPage';
import { FeelingsPage } from './FeelingsPage';
import { JournalPage } from './JournalPage';
import { PlansPage } from './PlansPage';
import { ProgressPage } from './ProgressPage';
import { ThoughtsPage } from './ThoughtsPage';
import { ToActPage } from './ToActPage';
import s from './capture-page.module.css';

const links = [
  { to: '/capture', label: 'Feelings', Icon: Heart, end: true },
  { to: '/capture/thoughts', label: 'Thoughts', Icon: MessageSquare, end: false },
  { to: '/capture/act', label: 'To act on', Icon: SquareCheck, end: false },
  { to: '/capture/events', label: 'Events', Icon: Star, end: false },
  { to: '/capture/journal', label: 'Journal', Icon: BookOpen, end: false },
  { to: '/capture/plans', label: 'Plans', Icon: ListTodo, end: false },
  { to: '/capture/progress', label: 'Progress', Icon: TrendingUp, end: false },
  { to: '/capture/categories', label: 'Feeling categories', Icon: Palette, end: false },
];

export function CapturePage() {
  return (
    <div className={s.layout}>
      <aside className={s.side}>
        <nav aria-label="Capture">
          {links.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={s.link ?? ''}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className={s.content}>
        <Routes>
          <Route index element={<FeelingsPage />} />
          <Route path="thoughts" element={<ThoughtsPage />} />
          <Route path="act" element={<ToActPage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="events/:id" element={<EventPage />} />
          <Route path="journal" element={<JournalPage />} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="categories" element={<FeelingCategoriesPage />} />
          <Route path="*" element={<Navigate to="/capture" replace />} />
        </Routes>
      </div>
    </div>
  );
}
