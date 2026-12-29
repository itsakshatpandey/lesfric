import type { ReachJobHead } from '@lesfric/contracts';
import { roleType, SOURCES } from './filters';

export const APPLIED_STAGES = ['applied', 'test', 'interview', 'offer', 'rejected'] as const;
export type AppliedStage = (typeof APPLIED_STAGES)[number];

export const STAGE_NAMES: Record<ReachJobHead['stage'], string> = {
  new: 'New',
  shortlisted: 'Shortlisted',
  skipped: 'Skipped',
  applied: 'Applied',
  test: 'Test',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
};

/** Sent, whatever came of it. A skipped role that was applied to still counts. */
export const applied = (jobs: readonly ReachJobHead[]) =>
  jobs.filter((j) => j.appliedAt !== null || APPLIED_STAGES.some((s) => s === j.stage));

const replied = (j: ReachJobHead) => ['test', 'interview', 'offer', 'rejected'].includes(j.stage);

export function numbers(jobs: readonly ReachJobHead[]) {
  const sent = applied(jobs);
  return {
    roles: sent.length,
    companies: new Set(sent.map((j) => j.companyName)).size,
    replies: sent.filter(replied).length,
    interviews: sent.filter((j) => j.stage === 'interview' || j.stage === 'offer').length,
  };
}

export const due = (jobs: readonly ReachJobHead[], now = Date.now()) =>
  jobs.filter((j) => j.stage === 'applied' && j.followUpAt && Date.parse(j.followUpAt) <= now);

export function group(jobs: readonly ReachJobHead[], by: 'company' | 'stage') {
  const out = new Map<string, ReachJobHead[]>();
  const sorted = [...jobs].sort((a, b) => (b.appliedAt ?? '').localeCompare(a.appliedAt ?? ''));
  for (const job of sorted) {
    const key = by === 'company' ? job.companyName : STAGE_NAMES[job.stage];
    out.set(key, [...(out.get(key) ?? []), job]);
  }
  return [...out].map(([name, list]) => ({ name, jobs: list }));
}

/** Only groups big enough to mean something, always with the counts. */
export function replyRates(jobs: readonly ReachJobHead[]) {
  const sent = applied(jobs);
  const rates = (name: string, keyOf: (j: ReachJobHead) => string) => {
    const groups = new Map<string, ReachJobHead[]>();
    for (const j of sent) groups.set(keyOf(j), [...(groups.get(keyOf(j)) ?? []), j]);
    return {
      name,
      rows: [...groups]
        .filter(([, list]) => list.length >= 5)
        .map(([key, list]) => ({ key, replies: list.filter(replied).length, of: list.length })),
    };
  };
  return [
    rates('By source', (j) => SOURCES[j.origin]),
    rates('By role', (j) => roleType(j.title)),
  ].filter((r) => r.rows.length);
}
