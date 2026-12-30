import { cityFits, titleFits } from './filters.js';
import { judge } from './judge.js';
import { INDIA, place } from './place.js';
import { asks } from './skills.js';
import { jobKey, normaliseTitle } from './text.js';
import type { Job, Origin, Place, Settings, YcFacts } from './types.js';

export interface Incoming {
  title: string;
  location: string;
  remote?: boolean | undefined;
  allowed?: string[] | undefined;
  yc?: YcFacts | null | undefined;
  description: string | null;
  salaryText: string | null;
}

export const placeOf = (p: Incoming, origin: Origin, description: string): Place =>
  place({
    title: p.title,
    location: p.location,
    remote: p.remote === true,
    allowed: p.allowed,
    visa: p.yc?.visa,
    description,
    yc: origin === 'yc',
  });

/** Whether a posting is worth storing, going by its title and place alone. */
export function keep(p: Incoming, origin: Origin, settings: Settings): boolean {
  if (p.title !== 'Several roles' && !titleFits(p.title, settings)) return false;
  const where = placeOf(p, origin, '');
  if (where === 'restricted') return false;
  if (where === 'abroad' && !settings.abroad) return false;
  if (where === 'remote_unclear' && !settings.unclearRemote) return false;
  return where !== 'india' || cityFits(p.location, settings.cities) !== 'no';
}

/** Everything that is worked out from a posting's text. */
export function assess(
  p: Incoming,
  origin: Origin,
  settings: Settings,
  customSkills: readonly string[],
): Pick<Job, 'place' | 'verdict' | 'reasons' | 'salary' | 'asks'> {
  const description = p.description ?? '';
  const where = placeOf(p, origin, description);
  const judged = judge(
    {
      title: p.title,
      description,
      location: p.location,
      place: where,
      origin,
      yc: p.yc ?? null,
      salaryText: p.salaryText,
    },
    settings,
  );
  return { place: where, ...judged, asks: description ? asks(description, customSkills) : null };
}

/** The title without places at its end: "AI Data - Pune, India" is "AI Data". */
export function baseTitle(title: string): string {
  let out = title;
  for (;;) {
    const tail = /\s*(?:[-–|,]\s*([^-–|,()]+)|\(([^()]*)\))\s*$/.exec(out);
    if (!tail || tail.index === 0 || !INDIA.test(tail[1] ?? tail[2] ?? '')) return out;
    out = out.slice(0, tail.index);
  }
}

/** What has to change for a posting to count as changed. */
export const sameness = (title: string, description: string): string =>
  `${normaliseTitle(baseTitle(title))}\n${description.toLowerCase().replace(/\s+/g, ' ').trim()}`;

export const keyOf = (company: string, title: string): string => jobKey(company, baseTitle(title));

/** Lower is better: the company's own feed, then YC, remote boards, Adzuna and mail. */
export const rank = (origin: Origin): number =>
  origin === 'feed' || origin === 'link'
    ? 0
    : origin === 'yc'
      ? 1
      : origin === 'adzuna' || origin === 'map'
        ? 3
        : origin === 'mail'
          ? 4
          : 2;
