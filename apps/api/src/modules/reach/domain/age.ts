import type { Job, Settings } from './types.js';

const DAY = 86_400_000;

/** The oldest posting worth keeping. */
export const oldest = (settings: Settings, now: Date): Date =>
  new Date(now.getTime() - settings.maxAgeDays * DAY);

/** Why a job is too old to be worth applying to, or null. Undated ones age from when first seen. */
export function tooOld(
  job: { postedAt: Date | null } & Partial<Pick<Job, 'firstSeenAt' | 'origin'>>,
  settings: Settings,
  now: Date,
): string | null {
  if (job.origin === 'link') return null;
  const at = job.postedAt ?? job.firstSeenAt;
  if (!at || at >= oldest(settings, now)) return null;
  const days = Math.floor((now.getTime() - at.getTime()) / DAY);
  return `${job.postedAt ? 'Posted' : 'First seen'} ${String(days)} days ago`;
}
