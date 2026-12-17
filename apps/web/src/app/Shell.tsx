import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth, useUser } from '../modules/identity';
import { Button } from '../shared/ui/Button';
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
  return (
    <div className={s.shell}>
      <header className={s.bar}>
        <div className={s.me}>
          <span className={s.avatar} aria-hidden="true">
            {initials(user.displayName)}
          </span>
          <span className={s.hello}>
            <b>{greeting(new Date().getHours())}</b>
            <span className={s.name}>{user.displayName}</span>
          </span>
        </div>
        <nav className={s.nav} aria-label="Sections">
          <NavLink to="/goals" className={s.link ?? ''}>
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
        {actions}
        <Button icon aria-label="Sign out" title="Sign out" onClick={logout}>
          <LogOut size={17} />
        </Button>
      </header>
      <main className={s.main}>
        <Outlet />
      </main>
    </div>
  );
}
