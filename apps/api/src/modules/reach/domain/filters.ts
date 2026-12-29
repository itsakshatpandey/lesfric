import { INDIA } from './place.js';
import { escapeRegExp } from './text.js';
import type { Settings } from './types.js';

export const ROLE =
  /\b(software|sde|swe|developer|backend|back.end|full.?stack|front.?end|member of technical staff|mts|amts|platform engineer|infrastructure engineer|systems? engineer|machine learning|ml engineer|ai engineer|data engineer|quant\w* (developer|engineer|researcher|strategist)|site reliability|sre|product engineer|founding engineer|forward deployed)\b/i;
export const SENIOR =
  /\b(senior|sr|snr|staff|principal|manager|lead|director|architect|head|vp|vice president|president|distinguished|fellow|expert|iii|iv|v|contract|contractor|ftc|sales|account|recruiter|consultant|lmts|smts|pmts|avp)\b/i;
export const INTERN = /\b(intern|internship)\b/i;

const word = (value: string) =>
  new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(value)}(?![A-Za-z0-9])`, 'i');

export function titleFits(title: string, settings: Settings): boolean {
  if (!ROLE.test(title) && !settings.extraRoles.some((r) => word(r).test(title))) return false;
  // "Member of technical staff" is a normal title, not a staff-level one.
  const rest = title.replace(/member of technical staff/gi, 'mts');
  if (SENIOR.test(rest)) return false;
  if (settings.hiddenWords.some((w) => word(w).test(title))) return false;
  return !INTERN.test(title) || settings.internships;
}

const ALIASES = [
  ['bangalore', 'bengaluru'],
  ['gurgaon', 'gurugram'],
  ['delhi', 'new delhi'],
];

/** `yes`, `no`, or the location names no city at all. */
export function cityFits(location: string, cities: readonly string[]): 'yes' | 'no' | 'unstated' {
  if (!cities.length) return 'yes';
  const wanted = cities.flatMap(
    (c) => ALIASES.find((a) => a.includes(c.toLowerCase())) ?? [c.toLowerCase()],
  );
  const text = location.toLowerCase();
  if (wanted.some((c) => word(c).test(text))) return 'yes';
  const named = INDIA.exec(text.replace(/\b(india|ind)\b/g, ''));
  return named ? 'no' : 'unstated';
}
