import { LogOut } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { useAuth, useUser } from '../modules/identity';
import { Button } from '../shared/ui/Button';
import s from './shell.module.css';

export function Shell() {
  const user = useUser();
  const { logout } = useAuth();
  return (
    <div className={s.shell}>
      <header className={s.bar}>
        <span className={s.brand}>LESFRIC</span>
        <span className={s.where}>
          <span className="label">Reflect /</span>
          <NavLink to="/goals" className={s.nav ?? ''}>
            Commit
          </NavLink>
        </span>
        <span className={s.user}>
          {user.displayName}
          <Button variant="ghost" icon aria-label="Sign out" title="Sign out" onClick={logout}>
            <LogOut size={15} />
          </Button>
        </span>
      </header>
      <main className={s.main}>
        <Outlet />
      </main>
    </div>
  );
}
