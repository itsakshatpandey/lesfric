import { useLocation } from 'react-router';
import { Landscape, type Place } from '../shared/ui/Landscape';
import s from './section-banner.module.css';

const sections: { match: RegExp; place: Place; title: string; about: string }[] = [
  // The goal tree and the week need the whole screen, and Reflect's day page draws its own sky.
  {
    match: /^\/(goals(\/[^/]+)?|commit\/.*)\/?$/,
    place: 'mountains',
    title: 'Commit',
    about: 'What you’re climbing towards',
  },
  { match: /^\/chronicle(\/|$)/, place: 'sea', title: 'Chronicle', about: 'Where your time goes' },
  {
    match: /^\/connect(\/|$)/,
    place: 'village',
    title: 'Connect',
    about: 'Who you spend it with',
  },
  { match: /^\/capture(\/|$)/, place: 'lake', title: 'Capture', about: 'What it was like' },
  { match: /^\/stats(\/|$)/, place: 'stars', title: 'Stats', about: 'What it all adds up to' },
  {
    match: /^\/reflect\/insights(\/|$)/,
    place: 'stars',
    title: 'Looking back',
    about: 'What your days add up to',
  },
];

/** The landscape at the top of each section. */
export function SectionBanner() {
  const { pathname } = useLocation();
  const section = sections.find((x) => x.match.test(pathname));
  if (!section) return null;
  return (
    <div className={s.wrap}>
      <div key={section.place} className={s.banner} data-place={section.place} aria-hidden="true">
        <Landscape place={section.place} fit />
        <div className={s.words}>
          <b>{section.title}</b>
          <span>{section.about}</span>
        </div>
      </div>
    </div>
  );
}
