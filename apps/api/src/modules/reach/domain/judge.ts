import { tooOld } from './age.js';
import { cityFits, titleFits } from './filters.js';
import { salary } from './pay.js';
import type { Origin, Place, Salary, Settings, Verdict, YcFacts } from './types.js';

const YEARS =
  /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*(\d{1,2})\s*\+?)?\s*(?:years?|yrs?)\b(?=(.{0,70}))/gi;
const ABOUT_WORK = /experience|exp\b|in software|building|working|relevant|professional|industry/;
const FRESH =
  /new grad|campus (hire|recruit)|fresher|recent graduate|fresh graduate|early.career|entry.level|university graduate|graduating (in|by)|\b20(26|27) (batch|grad)|batch of 20|\b0\s*(-|–|to)\s*[123]\s*(years|yrs)/i;

/** How postings for experienced people read when they give no number. */
const SENIOR_TEXT =
  /\b(seasoned|mentor(ing)? (junior|other|engineers|teammates|team members)|(deep|extensive|significant|substantial) (hands.on )?(experience|expertise|knowledge|understanding)|proven (experience|track record|ability)|(strong )?track record of|(several|many|multiple) years|you('|’)?(ve| have) (led|scaled|shipped|owned)|led (the|a|teams?|projects?)|lead (the|a) (design|architecture|team)|years of (professional |relevant |industry )?experience)\b/i;
export const READS_SENIOR = 'Reads like a role for experienced people';

export function statedYears(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(YEARS)) {
    const years = Number(m[1]);
    const near = (text.slice(Math.max(0, m.index - 60), m.index) + (m[3] ?? '')).toLowerCase();
    if (years <= 20 && ABOUT_WORK.test(near)) out.push(years);
  }
  return out;
}

export function titleYears(title: string): number[] {
  // A space at the end lets the lookahead match at the end of a title.
  return [...`${title} `.matchAll(YEARS)].map((m) => Number(m[1])).filter((n) => n <= 20);
}

export function titleLevel(title: string): number | null {
  const t = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(YEARS, ' ');
  if (/(?<![\w.])3(?![\w.])/.test(t)) return 4;
  if (/\bII\b|(?<![\w.])2(?![\w.])/.test(t)) return 2;
  return null;
}

export function batches(text: string): number[] {
  const found = new Set<number>();
  const near = /batch|graduat|class of|pass(ed|ing)?[ -]?out/i;
  for (const m of text.matchAll(/\b20(2[4-9]|30)\b/g)) {
    const around = text.slice(Math.max(0, m.index - 40), m.index + 44);
    if (near.test(around)) found.add(Number(m[0]));
  }
  for (const m of text.matchAll(/\b(20(?:2[4-9]|30))\s*(?:-|–|to|and)\s*(20(?:2[4-9]|30))\b/g)) {
    const [from, to] = [Number(m[1]), Number(m[2])];
    const range = /between|to|-|–/i.test(
      text.slice(Math.max(0, m.index - 12), m.index + m[0].length),
    );
    if (range && found.has(from)) for (let y = from; y <= to; y++) found.add(y);
  }
  return [...found].sort((a, b) => a - b);
}

const list = (values: number[]) =>
  values.length < 2
    ? String(values[0])
    : `${values.slice(0, -1).join(', ')} and ${String(values.at(-1))}`;

export interface Facts {
  title: string;
  description: string;
  location: string;
  place: Place;
  origin: Origin;
  yc: Pick<YcFacts, 'minExperience'> | null;
  /** The feed's own pay text, which wins over the description. */
  salaryText: string | null;
}

export interface Judgement {
  verdict: Verdict;
  reasons: string[];
  salary: Salary | null;
}

export function judge(facts: Facts, settings: Settings): Judgement {
  const { title, description, place, origin, yc } = facts;
  const pay =
    (facts.salaryText ? salary(facts.salaryText, settings) : null) ?? salary(description, settings);
  if (pay && (place === 'remote_ok' || place === 'remote_unclear') && pay.currency !== 'INR') {
    pay.shown += ', may be adjusted for India';
  }
  const done = (verdict: Verdict, ...reasons: string[]): Judgement => ({
    verdict,
    reasons,
    salary: pay,
  });
  if (place === 'restricted') return done('out', 'Not open to people in India');

  const Y = settings.maxYears;
  const G = settings.gradYear;
  let stated = statedYears(description);
  let fresh = FRESH.test(`${title}\n${description}`);
  if (yc) {
    stated = [];
    if (/new grads ok|^any/i.test(yc.minExperience)) {
      stated = [0];
      fresh = true;
    } else if (/\d/.test(yc.minExperience)) {
      stated = [Number(/\d+/.exec(yc.minExperience)?.[0])];
    }
  }
  const inTitle = titleYears(title);
  const level = titleLevel(title);
  const batch = batches(`${title}\n${description}`);
  const caveats: string[] = [];
  let ceiling: Verdict = 'match';

  if (batch.length && !batch.includes(G)) return done('out', `For the ${list(batch)} batches`);
  const min = settings.minSalaryLakh;
  if (pay?.lakhMax != null && min != null && pay.lakhMax < min) {
    const reason = `Pays up to ₹${String(Math.round(pay.lakhMax * 10) / 10)} L`;
    if (origin !== 'yc') return done('out', reason);
    ceiling = 'maybe';
    caveats.push(reason);
  }
  if (inTitle.length && Math.min(...inTitle) > Y) {
    return done('out', `Title asks for ${String(Math.min(...inTitle))}+ years`);
  }
  // Years in the title speak for the whole posting.
  if (inTitle.length) stated = inTitle;
  if (place === 'remote_unclear') {
    ceiling = 'maybe';
    caveats.push("Remote, but doesn't say if India is allowed");
  }
  if (place === 'india' && cityFits(facts.location, settings.cities) === 'unstated') {
    caveats.push('City not stated');
  }
  // Only the start of the description is there, so it can't promise much.
  if (origin === 'adzuna' && !fresh) ceiling = 'maybe';

  const result = (verdict: Verdict, reason: string) =>
    done(verdict === 'match' && ceiling === 'maybe' ? 'maybe' : verdict, reason, ...caveats);
  const low = stated.length ? Math.min(...stated) : null;
  const high = stated.length ? Math.max(...stated) : null;

  if (low === null && level !== null && level > Y + 1)
    return done('out', `Level ${String(level === 4 ? 3 : level)} role`);
  if (low !== null && (low > Y + 1 || (low === Y + 1 && (high as number) > low))) {
    return done('out', `Asks for ${String(low)}+ years`);
  }
  if (stated.length && stated.every((n) => n === Y + 1)) {
    return result('maybe', `Asks for ${String(Y + 1)} years`);
  }
  if (level !== null) return result('maybe', `Level ${String(level === 4 ? 3 : level)} role`);
  if (low !== null && low <= Y && (high as number) > Y + 1 && !fresh) {
    return result('maybe', `Mentions both ${String(low)} and ${String(high)} years`);
  }
  if (fresh) return result('match', 'Open to freshers');
  if (batch.includes(G)) return result('match', `${String(G)} batch`);
  if (low !== null && low <= Y) {
    const top = high !== low ? high : null;
    return result(
      'match',
      `Asks for ${String(low)}${top === null ? '' : `–${String(top)}`} ${top === null && low === 1 ? 'year' : 'years'}`,
    );
  }
  if (title === 'Several roles') return result('maybe', 'Several roles in one post');
  if (!description.trim()) return result('maybe', 'Description not read, open it to check');
  if (SENIOR_TEXT.test(description)) return result('maybe', READS_SENIOR);
  return result('maybe', 'No experience stated');
}

/** Whether a stored job still passes the title and city settings. */
export function hiddenBySettings(
  job: { title: string; location: string; place: Place; origin: Origin },
  settings: Settings,
): string | null {
  if (job.origin === 'link') return null;
  if (job.title !== 'Several roles' && !titleFits(job.title, settings)) {
    return 'Hidden by your title settings';
  }
  if (job.place === 'india' && cityFits(job.location, settings.cities) === 'no') {
    return 'Not in your cities';
  }
  if (job.place === 'abroad' && !settings.abroad) return 'Outside India';
  if (job.place === 'remote_unclear' && !settings.unclearRemote) {
    return "Doesn't say if India is allowed";
  }
  return null;
}

/** Why a job that nothing has been done with is not shown now, or null when it is. */
export function hiddenNow(
  job: {
    title: string;
    location: string;
    place: Place;
    origin: Origin;
    postedAt: Date | null;
    firstSeenAt: Date;
  },
  settings: Settings,
  now: Date,
): string | null {
  if (job.origin === 'link') return null;
  if (job.origin === 'yc' && !settings.yc) return 'YC search is off';
  if (job.origin !== 'yc' && job.place === 'india' && !settings.india) return 'India search is off';
  if ((job.place === 'remote_ok' || job.place === 'remote_unclear') && !settings.remote) {
    return 'Remote search is off';
  }
  return hiddenBySettings(job, settings) ?? tooOld(job, settings, now);
}
