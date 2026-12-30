import { Plus, Settings } from 'lucide-react';
import { useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { Pills } from '../../../shared/ui/Pills';
import { AddJobDialog } from '../components/AddJobDialog';
import { SettingsDialog } from '../components/SettingsDialog';
import { Overview } from '../components/Overview';
import s from '../reach.module.css';
import theme from '../theme.module.css';
import { CompaniesPage } from './CompaniesPage';
import { FindPage } from './FindPage';
import { JobPage } from './JobPage';
import { ProfilePage } from './ProfilePage';
import { SkillsPage } from './SkillsPage';
import { TrackPage } from './TrackPage';

const TABS = ['Jobs', 'Applied', 'Companies', 'Skills', 'My resume'] as const;
const PATHS: Record<(typeof TABS)[number], string> = {
  Jobs: '/reach',
  Applied: '/reach/applied',
  Companies: '/reach/companies',
  Skills: '/reach/skills',
  'My resume': '/reach/resume',
};

export function ReachPage() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState(false);
  const tab = TABS.find((t) => t !== 'Jobs' && pathname.startsWith(PATHS[t])) ?? 'Jobs';
  return (
    <div className={s.page}>
      <span className={theme.room} hidden />
      <div className={s.bar}>
        <div className={s.tabs}>
          <Pills
            label="Reach"
            options={TABS}
            value={tab}
            onChange={(next) => void navigate(PATHS[next])}
          />
        </div>
        <span className={s.grow} />
        <Button
          icon
          aria-label="Add a job"
          title="Add a job"
          onClick={() => {
            setAdding(true);
          }}
        >
          <Plus size={17} />
        </Button>
        <Button
          icon
          aria-label="Settings"
          title="Settings"
          onClick={() => {
            setSettings(true);
          }}
        >
          <Settings size={17} />
        </Button>
      </div>
      <Routes>
        <Route
          index
          element={
            <>
              <Overview />
              <FindPage />
            </>
          }
        />
        <Route path="jobs/:id" element={<JobPage />} />
        <Route path="applied" element={<TrackPage />} />
        <Route path="companies" element={<CompaniesPage />} />
        <Route path="skills" element={<SkillsPage />} />
        <Route path="resume" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/reach" replace />} />
      </Routes>
      <footer className={s.credit}>
        Some jobs come from the{' '}
        <a className={s.link} href="https://career-ops.org" target="_blank" rel="noreferrer">
          career-ops Map
        </a>
        , an open index of companies’ own postings.
      </footer>
      {adding && (
        <AddJobDialog
          onClose={() => {
            setAdding(false);
          }}
        />
      )}
      {settings && (
        <SettingsDialog
          onClose={() => {
            setSettings(false);
          }}
        />
      )}
    </div>
  );
}
