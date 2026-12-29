import { StatPanels } from '../../../stats';
import { Stats } from '../components/Stats';
import s from './layout.module.css';

export function StatsPage() {
  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>Statistics</h1>
      <>
        <Stats />
        <StatPanels section="chronicle" />
      </>
    </>
  );
}
