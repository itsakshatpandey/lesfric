import { NavLink } from 'react-router';
import { useSettings } from '../hooks/queries';

/** The section only shows where the server has Collect switched on. */
export function CollectLink({ className }: { className: string }) {
  const settings = useSettings();
  return settings.data ? (
    <NavLink to="/collect" className={className}>
      Collect
    </NavLink>
  ) : null;
}
