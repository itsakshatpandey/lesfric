import type { ReachJobHead } from '@lesfric/contracts';
import { asksOf, gaps, type States } from './skills';

export const WHERE = ['For you', 'Top companies', 'Remote', 'Startups', 'All', 'Saved'] as const;
export type Where = (typeof WHERE)[number];

export const ROLES = [
  'Backend',
  'Frontend',
  'Full stack',
  'AI and ML',
  'Data',
  'Quant',
  'Infrastructure',
  'Other',
] as const;
export type Role = (typeof ROLES)[number];

const ROLE_RULES: [Role, RegExp][] = [
  ['Quant', /quant|trading|strateg/i],
  ['AI and ML', /machine learning|\bml\b|\bai\b|deep learning|llm|data scien|research engineer/i],
  ['Full stack', /full.?stack/i],
  ['Frontend', /front.?end|\bui\b|react|web developer|android|\bios\b|mobile/i],
  ['Data', /\bdata\b|analytics/i],
  [
    'Infrastructure',
    /infrastructure|platform|devops|\bsre\b|reliability|cloud|systems? engineer|kernel|network/i,
  ],
  ['Backend', /back.?end|server|\bapi\b|java|golang|python|\bc\+\+/i],
];

export const roleType = (title: string): Role =>
  ROLE_RULES.find(([, rx]) => rx.test(title))?.[0] ?? 'Other';

export const CITIES: [string, RegExp][] = [
  ['Bengaluru', /bengaluru|bangalore/i],
  ['Hyderabad', /hyderabad/i],
  ['Pune', /pune/i],
  ['Gurugram', /gurugram|gurgaon/i],
  ['Noida', /noida/i],
  ['Mumbai', /mumbai/i],
  ['Chennai', /chennai/i],
  ['Delhi', /delhi/i],
];

export const SOURCES: Record<ReachJobHead['origin'], string> = {
  feed: 'Company site',
  yc: 'Y Combinator',
  himalayas: 'Himalayas',
  remoteok: 'Remote OK',
  remotive: 'Remotive',
  jobicy: 'Jobicy',
  wwr: 'We Work Remotely',
  hackernews: 'Hacker News',
  adzuna: 'Jobs by Adzuna',
  map: 'career-ops Map',
  link: 'Added by you',
  mail: 'LinkedIn mail',
};

export const isRemote = (job: ReachJobHead) =>
  job.place === 'remote_ok' || job.place === 'remote_unclear';

/** The description reads like a role for experienced people, though it names no number of years. */
export const readsSenior = (job: ReachJobHead) =>
  job.reasons.some((r) => /experienced people/i.test(r));

const isStartup = (job: ReachJobHead) =>
  job.origin === 'yc' || job.alsoOn.includes('yc') || job.yc !== null || job.group === 'startup';

export function inWhere(job: ReachJobHead, where: Where): boolean {
  switch (where) {
    case 'For you':
      return !readsSenior(job) && job.fit?.level !== 'weak';
    case 'Top companies':
      return job.top;
    case 'Remote':
      return isRemote(job);
    case 'Startups':
      return isStartup(job);
    case 'Saved':
      return job.stage === 'shortlisted';
    case 'All':
      return true;
  }
}

/** How suitable it looks, in words that need no explaining. */
export function verdictOf(job: ReachJobHead): { text: string; tone: 'good' | 'fair' | 'doubt' } {
  if (job.verdict === 'out') return { text: 'Ruled out', tone: 'doubt' };
  if (job.fit?.level === 'strong') return { text: 'Strong match', tone: 'good' };
  if (job.fit?.level === 'good') return { text: 'Good match', tone: 'good' };
  if (job.fit?.level === 'weak') return { text: 'Weak match', tone: 'doubt' };
  if (readsSenior(job)) return { text: 'Might be senior', tone: 'doubt' };
  return job.verdict === 'match'
    ? { text: 'Good match', tone: 'good' }
    : { text: 'Worth a look', tone: 'fair' };
}

export const PLACE: Record<ReachJobHead['place'], string> = {
  india: 'India',
  remote_ok: 'Remote, open to India',
  remote_unclear: 'Remote, may not allow India',
  abroad: 'Outside India',
  restricted: 'Not open to India',
};

export const placeText = (job: ReachJobHead): string => {
  const city = job.location.replace(/^[\s,]+/, '');
  if (job.place === 'india') return city || 'India';
  return city ? `${city} · ${PLACE[job.place]}` : PLACE[job.place];
};

/** What the job pays, in lakh a year: its own figure, else what the company is known to pay. */
export const payOf = (job: ReachJobHead): number | null => job.salary?.lakhMax ?? job.payLakh;

/** The same as payText without where the figure comes from; null when nothing is known. */
export function payShort(job: ReachJobHead): string | null {
  if (job.salary) return job.salary.shown;
  if (job.payLakh === null) return null;
  return `${job.payBasis === 'likely' ? 'Likely above' : 'Around'} ₹${String(job.payLakh)} L a year`;
}

export function payText(job: ReachJobHead): string {
  if (job.salary) return job.salary.shown;
  if (job.payLakh === null) return 'Pay not known';
  const lakh = String(job.payLakh);
  if (job.payBasis === 'likely') return `Probably above ₹${lakh} L (our guess)`;
  if (job.payBasis === 'yours') return `₹${lakh} L (your figure)`;
  return `₹${lakh} L, ${job.payNote ?? 'reported for the company'}`;
}

export interface Filters {
  where: Where;
  q: string;
  role: string;
  city: string;
  group: string;
  source: string;
  pay: number | null;
  hideUnknownPay: boolean;
  fit: string;
  missing: string;
  skill: string;
  /** Most years a job may ask for, or 'none' for jobs that don't say. */
  exp: string;
  /** Posted within this many days, or '' for any time. */
  posted: string;
  /** '' is newest first, 'best' the better matches first. */
  sort: string;
  freshers: boolean;
  out: boolean;
}

export function readFilters(params: URLSearchParams): Filters {
  const where = params.get('where');
  const pay = Number(params.get('pay'));
  return {
    where: WHERE.find((w) => w === where) ?? 'For you',
    q: params.get('q') ?? '',
    role: params.get('role') ?? '',
    city: params.get('city') ?? '',
    group: params.get('group') ?? '',
    source: params.get('source') ?? '',
    pay: pay > 0 ? pay : null,
    hideUnknownPay: params.get('known') === '1',
    fit: params.get('fit') ?? '',
    missing: params.get('missing') ?? '',
    skill: params.get('skill') ?? '',
    exp: params.get('exp') ?? '',
    posted: params.get('posted') ?? '',
    sort: params.get('sort') ?? '',
    freshers: params.get('fresh') === '1',
    out: params.get('out') === '1',
  };
}

const FRESH = /fresher|batch|asks for 0/i;

/** The fewest years the posting asks for, going by why it was judged; null if that says nothing. */
export function yearsAsked(job: ReachJobHead): number | null {
  for (const reason of job.reasons) {
    if (/open to freshers|^\d{4} batch/i.test(reason)) return 0;
    const years = /(?:asks for|mentions both) (\d+)/i.exec(reason)?.[1];
    if (years) return Number(years);
  }
  return null;
}

/** Ruled out only for asking too many years, so choosing that many shows it. */
const onlyTooSenior = (job: ReachJobHead) => /asks for \d+\+/i.test(job.reasons[0] ?? '');

function experienceFits(job: ReachJobHead, exp: string): boolean {
  if (!exp) return true;
  const years = yearsAsked(job);
  return exp === 'none' ? years === null : years !== null && years <= Number(exp);
}

export function experienceText(job: ReachJobHead): string {
  const years = yearsAsked(job);
  if (years === null) return 'Experience not stated';
  return years === 0 ? 'Open to freshers' : `${String(years)}+ years`;
}

/** When it was posted, or when Reach first saw it if the source gives no date. */
export const dateOf = (job: ReachJobHead) => job.postedAt ?? job.firstSeenAt;

export function passes(job: ReachJobHead, f: Filters, all: States): boolean {
  if (job.stage !== 'new' && job.stage !== 'shortlisted') return false;
  if (job.closedAt && job.stage !== 'shortlisted') return false;
  const wanted = f.exp !== '' && onlyTooSenior(job);
  if (job.verdict === 'out' && !f.out && !wanted && job.stage !== 'shortlisted') return false;
  if (!experienceFits(job, f.exp)) return false;
  if (f.posted && Date.now() - Date.parse(dateOf(job)) > Number(f.posted) * 86_400_000) {
    return false;
  }
  if (!inWhere(job, f.where)) return false;
  if (f.q) {
    const text = `${job.title} ${job.companyName} ${job.location}`.toLowerCase();
    if (
      !f.q
        .toLowerCase()
        .split(/\s+/)
        .every((w) => text.includes(w))
    )
      return false;
  }
  if (f.role && roleType(job.title) !== f.role) return false;
  if (f.city && !CITIES.find(([name]) => name === f.city)?.[1].test(job.location)) return false;
  if (f.group && job.group !== f.group) return false;
  if (f.source && job.origin !== f.source) return false;
  const pay = payOf(job);
  if (f.pay !== null && pay !== null) {
    const guessed = !job.salary && job.payBasis === 'likely';
    if (guessed ? f.pay > 20 : pay < f.pay) return false;
  }
  if (f.hideUnknownPay && pay === null) return false;
  if (f.fit && job.fit?.level !== f.fit) return false;
  if (f.missing !== '') {
    const found = gaps(job, all);
    if (!found || found.missing.length > Number(f.missing)) return false;
  }
  if (f.skill && !asksOf(job)?.some((a) => a.any.includes(f.skill))) return false;
  return !f.freshers || job.reasons.some((r) => FRESH.test(r));
}

const FIT_RANK = { strong: 0, good: 1, weak: 3 } as const;

/** Matches first, then the better fit, then known good pay, then the newest. */
export function byBest(minPay: number) {
  const unread = (j: ReachJobHead) => j.reasons.some((r) => r.startsWith('Description not read'));
  const verdict = (j: ReachJobHead) =>
    j.verdict === 'match' ? 0 : j.verdict === 'out' ? 3 : unread(j) ? 2 : 1;
  const fit = (j: ReachJobHead) => (j.fit ? FIT_RANK[j.fit.level] : 2);
  const paid = (j: ReachJobHead) => ((payOf(j) ?? 0) >= minPay && j.payBasis !== 'unknown' ? 0 : 1);
  return (a: ReachJobHead, b: ReachJobHead) =>
    verdict(a) - verdict(b) ||
    fit(a) - fit(b) ||
    paid(a) - paid(b) ||
    b.firstSeenAt.localeCompare(a.firstSeenAt);
}

/** By the day it was posted, newest first; within a day, top companies, then the better match. */
export function byNewest(minPay: number) {
  const best = byBest(minPay);
  const day = (j: ReachJobHead) => dateOf(j).slice(0, 10);
  return (a: ReachJobHead, b: ReachJobHead) =>
    day(b).localeCompare(day(a)) || Number(b.top) - Number(a.top) || best(a, b);
}

/** The list under headings a person thinks in. Expects the newest first. */
export function byAge(list: ReachJobHead[], now = Date.now()) {
  const days = (j: ReachJobHead) => (now - Date.parse(dateOf(j))) / 86_400_000;
  return [
    { name: 'Last 24 hours', jobs: list.filter((j) => days(j) < 1) },
    { name: 'This week', jobs: list.filter((j) => days(j) >= 1 && days(j) < 7) },
    { name: 'Earlier', jobs: list.filter((j) => days(j) >= 7) },
  ].filter((g) => g.jobs.length);
}
