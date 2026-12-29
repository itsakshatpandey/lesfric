import { useState } from 'react';
import { Pills } from '../../../shared/ui/Pills';
import s from '../components/collect.module.css';
import { DistractionsScreen } from '../components/DistractionsScreen';
import { Mapping } from '../components/Mapping';
import { Review } from '../components/Review';
import { TimerSettings } from '../components/TimerSettings';
import { TrackedScreen } from '../components/TrackedScreen';

const tabs = ['Today', 'Tracked', 'Distractions', 'Mapping', 'Timer'] as const;

export function CollectPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]>('Today');
  return (
    <div className={s.page}>
      <header>
        <h1>Collect</h1>
        <p className={s.note}>Tracked for you. Nothing becomes an entry until you approve it.</p>
      </header>
      <Pills label="Section" small options={tabs} value={tab} onChange={setTab} />
      {tab === 'Today' && <Review />}
      {tab === 'Tracked' && <TrackedScreen />}
      {tab === 'Distractions' && <DistractionsScreen />}
      {tab === 'Mapping' && <Mapping />}
      {tab === 'Timer' && <TimerSettings />}
    </div>
  );
}
