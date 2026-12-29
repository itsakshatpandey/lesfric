import type { ReachJobHead, ReachSkills } from '@lesfric/contracts';

export type SkillState = 'resume' | 'known' | 'learning' | 'missing';
export type States = ReadonlyMap<string, SkillState>;
export type Ask = NonNullable<ReachJobHead['asks']>[number];

const BEST: SkillState[] = ['resume', 'known', 'learning', 'missing'];

export function states(skills: ReachSkills | undefined): States {
  const out = new Map<string, SkillState>();
  for (const s of skills?.skillSet ?? [])
    out.set(s.name, s.level === 'know' ? 'known' : 'learning');
  for (const name of skills?.onResume ?? []) out.set(name, 'resume');
  return out;
}

export const stateOf = (all: States, name: string): SkillState => all.get(name) ?? 'missing';

/** An ask that several skills meet takes the best of them. */
export const askState = (all: States, ask: Pick<Ask, 'any'>): SkillState =>
  BEST[Math.min(...ask.any.map((n) => BEST.indexOf(stateOf(all, n))))] ?? 'missing';

export const isGap = (state: SkillState) => state === 'learning' || state === 'missing';

export const label = (ask: Pick<Ask, 'any'>) => ask.any.join(' or ');

/** The job's asks, with what a comparison added, which counts as required. */
export function asksOf(job: ReachJobHead): Ask[] | null {
  const extra = job.fit?.otherSkills ?? [];
  if (!job.asks && !extra.length) return null;
  const have = new Set((job.asks ?? []).flatMap((a) => a.any.map((n) => n.toLowerCase())));
  return [
    ...(job.asks ?? []),
    ...extra
      .filter((n) => !have.has(n.toLowerCase()))
      .map((n) => ({ any: [n], need: 'must' as const })),
  ];
}

/** Required skills the user doesn't have, or null when the posting names none. */
export function gaps(job: ReachJobHead, all: States): { missing: Ask[]; required: number } | null {
  const asks = asksOf(job);
  if (!asks?.length) return null;
  const must = asks.filter((a) => a.need === 'must');
  return { missing: must.filter((a) => isGap(askState(all, a))), required: must.length };
}

export interface Demand {
  name: string;
  /** Jobs asking for it at all. */
  asked: number;
  /** Jobs that require it and where the user lacks it. */
  missing: number;
  plus: number;
  onlyGap: number;
}

/** What the suitable jobs of the last 90 days ask for. */
export function demand(
  jobs: readonly ReachJobHead[],
  all: States,
  now = Date.now(),
): { total: number; skills: Map<string, Demand> } {
  const since = now - 90 * 86_400_000;
  const suitable = jobs.filter((j) => j.verdict !== 'out' && Date.parse(j.lastSeenAt) >= since);
  const skills = new Map<string, Demand>();
  const of = (name: string) => {
    let d = skills.get(name);
    if (!d) {
      d = { name, asked: 0, missing: 0, plus: 0, onlyGap: 0 };
      skills.set(name, d);
    }
    return d;
  };
  for (const job of suitable) {
    const asks = asksOf(job) ?? [];
    const asked = new Set<string>();
    const missing = new Set<string>();
    const plus = new Set<string>();
    const open = asks.filter((a) => a.need === 'must' && isGap(askState(all, a)));
    for (const ask of asks) {
      // "Go or Rust" is lacking only when neither is known, and then it counts for both.
      const lacking = isGap(askState(all, ask));
      for (const name of ask.any) {
        asked.add(name);
        if (lacking && ask.need === 'must') missing.add(name);
        if (lacking && ask.need === 'plus') plus.add(name);
      }
    }
    for (const name of asked) of(name).asked++;
    for (const name of missing) of(name).missing++;
    for (const name of plus) if (!missing.has(name)) of(name).plus++;
    const only = open.length === 1 ? open[0] : undefined;
    for (const name of only?.any ?? []) of(name).onlyGap++;
  }
  return { total: suitable.length, skills };
}

export const learnNext = (skills: Map<string, Demand>): Demand[] =>
  [...skills.values()]
    .filter((d) => d.missing > 0)
    .sort((a, b) => b.missing - a.missing || b.plus - a.plus)
    .slice(0, 5);
