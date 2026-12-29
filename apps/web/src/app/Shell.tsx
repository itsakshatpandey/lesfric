import { ChartNoAxesColumn, LogOut, NotebookText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { ProfileDialog, useAuth, useUser } from '../modules/identity';
import { Button } from '../shared/ui/Button';
import { ThemeToggle } from '../shared/ui/ThemeToggle';
import { SectionBanner } from './SectionBanner';
import s from './shell.module.css';

function greeting(hour: number) {
  if (hour < 5) return 'Up late';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function Shell({ actions }: { actions?: ReactNode }) {
  const user = useUser();
  const { logout } = useAuth();
  const [editing, setEditing] = useState(false);
  // Commit's pages live under two paths, so its link can't work out that it is active.
  const inCommit = useLocation().pathname.startsWith('/commit/');
  return (
    <div className={s.shell}>
      <header className={s.bar}>
        <button
          type="button"
          className={s.me}
          title="Edit profile"
          onClick={() => {
            setEditing(true);
          }}
        >
          <span className={s.avatar} aria-hidden="true">
            {initials(user.displayName)}
          </span>
          <span className={s.hello}>
            <b>{greeting(new Date().getHours())}</b>
            <span className={s.name}>{user.displayName}</span>
          </span>
        </button>
        <nav className={s.nav} aria-label="Sections">
          <NavLink to="/reflect" className={s.link ?? ''}>
            Reflect
          </NavLink>
          <NavLink
            to="/goals"
            className={({ isActive }) => `${s.link ?? ''}${isActive || inCommit ? ' active' : ''}`}
          >
            Commit
          </NavLink>
          <NavLink to="/chronicle" className={s.link ?? ''}>
            Chronicle
          </NavLink>
          <NavLink to="/connect" className={s.link ?? ''}>
            Connect
          </NavLink>
          <NavLink to="/capture" className={s.link ?? ''}>
            Capture
          </NavLink>
        </nav>
        <span className={s.brand}>
          lesfric
          <i />
        </span>
        {/* Apart from the sections: these two look across all of them. */}
        <nav className={s.apart} aria-label="More">
          <NavLink to="/stats" className={s.link ?? ''} title="Stats">
            <ChartNoAxesColumn size={17} />
            <span>Stats</span>
          </NavLink>
          <NavLink to="/record" className={s.link ?? ''} title="Record">
            <NotebookText size={17} />
            <span>Record</span>
          </NavLink>
        </nav>
        {actions}
        <ThemeToggle />
        <Button icon aria-label="Sign out" title="Sign out" onClick={logout}>
          <LogOut size={17} />
        </Button>
      </header>
      {editing && (
        <ProfileDialog
          onClose={() => {
            setEditing(false);
          }}
        />
      )}
      <main className={s.main}>
        <SectionBanner />
        <Outlet />
      </main>
    </div>
  );
}
