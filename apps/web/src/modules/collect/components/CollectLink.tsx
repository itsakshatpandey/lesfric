import { Radar } from 'lucide-react';
import { NavLink } from 'react-router';
import { useSettings } from '../hooks/queries';

/** Its place in Chronicle's sidebar, only where the server has Collect switched on. */
export function CollectLink({ className }: { className: string }) {
  const settings = useSettings();
  return settings.data ? (
    <NavLink to="/chronicle/collect" className={className}>
      <Radar size={18} />
      Collect
    </NavLink>
  ) : null;
}
