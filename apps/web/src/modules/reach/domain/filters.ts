import type { ReachJobHead } from '@lesfric/contracts';
import { asksOf, gaps, type States } from './skills';

export const WHERE = ['All', 'India', 'YC', 'Remote'] as const;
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
  link: 'Added by you',
  mail: 'LinkedIn mail',
};

export const isRemote = (job: ReachJobHead) =>
  job.place === 'remote_ok' || job.place === 'remote_unclear';

export const inWhere = (job: ReachJobHead, where: Where) =>
  where === 'All'
    ? true
    : where === 'India'
      ? job.place === 'india'
      : where === 'YC'
        ? job.origin === 'yc' || job.alsoOn.includes('yc') || job.yc !== null
        : isRemote(job);

export const PLACE: Record<ReachJobHead['place'], string> = {
  india: 'India',
  remote_ok: 'Remote, open to India',
  remote_unclear: "Remote, doesn't say if India is allowed",
  abroad: 'Outside India',
  restricted: 'Not open to India',
};

/** What the job pays, in lakh a year: its own figure, else what the company is known to pay. */
export const payOf = (job: ReachJobHead): number | null => job.salary?.lakhMax ?? job.payLakh;

export function payText(job: ReachJobHead): string {
  if (job.salary) return job.salary.shown;
  if (job.payLakh === null) return 'Pay not known';
  const lakh = String(job.payLakh);
  if (job.payBasis === 'likely') return `Probably above ₹${lakh} L (our guess)`;
  if (job.payBasis === 'yours') return `₹${lakh} L (your figure)`;
  return `₹${lakh} L, ${job.payNote ?? 'reported for the company'}`;
}

export const FITS = ['strong', 'good', 'weak'] as const;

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
  freshers: boolean;
  out: boolean;
}

export function readFilters(params: URLSearchParams): Filters {
  const where = params.get('where');
  const pay = Number(params.get('pay'));
  return {
    where: WHERE.find((w) => w === where) ?? 'All',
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
    freshers: params.get('fresh') === '1',
    out: params.get('out') === '1',
  };
}

const FRESH = /fresher|batch|asks for 0/i;

export function passes(job: ReachJobHead, f: Filters, all: States): boolean {
  if (job.stage !== 'new' && job.stage !== 'shortlisted') return false;
  if (job.closedAt && job.stage !== 'shortlisted') return false;
  if (job.verdict === 'out' && !f.out && job.stage !== 'shortlisted') return false;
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
  const verdict = (j: ReachJobHead) => (j.verdict === 'match' ? 0 : j.verdict === 'maybe' ? 1 : 2);
  const fit = (j: ReachJobHead) => (j.fit ? FIT_RANK[j.fit.level] : 2);
  const paid = (j: ReachJobHead) => ((payOf(j) ?? 0) >= minPay && j.payBasis !== 'unknown' ? 0 : 1);
  return (a: ReachJobHead, b: ReachJobHead) =>
    verdict(a) - verdict(b) ||
    fit(a) - fit(b) ||
    paid(a) - paid(b) ||
    b.firstSeenAt.localeCompare(a.firstSeenAt);
}
