type Medium = 'in_person' | 'call' | 'video_call' | 'text' | 'other';

export const mediums: { value: Medium; label: string }[] = [
  { value: 'in_person', label: 'In person' },
  { value: 'call', label: 'Call' },
  { value: 'video_call', label: 'Video call' },
  { value: 'text', label: 'Text' },
  { value: 'other', label: 'Other' },
];

export const mediumLabel = (medium: Medium | null) =>
  mediums.find((m) => m.value === medium)?.label ?? null;

type Initiator = 'me' | 'them' | 'both';

export const initiators: { value: Initiator; label: string }[] = [
  { value: 'me', label: 'Me' },
  { value: 'them', label: 'Them' },
  { value: 'both', label: 'Both of us' },
];

const reachedOut = {
  me: 'You reached out',
  them: 'They reached out',
  both: 'You both reached out',
};

export const initiatedLabel = (initiatedBy: Initiator | null) =>
  initiatedBy && reachedOut[initiatedBy];

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

/** 'Rahul', 'Rahul and Ananya', 'Rahul, Ananya and 2 more' */
export function nameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'Someone';
  if (names.length === 2) return names.join(' and ');
  if (names.length === 3) return `${names.slice(0, 2).join(', ')} and ${names[2] ?? ''}`;
  return `${names.slice(0, 2).join(', ')} and ${String(names.length - 2)} more`;
}

/** '45m', '2h', '3h 05m' */
export function duration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${String(m)}m`;
  return m === 0 ? `${String(h)}h` : `${String(h)}h ${String(m).padStart(2, '0')}m`;
}

/** Minutes past midnight as 'HH:MM'. */
export function clock(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** Reads '9', '930', '9:30', '21.15' or '9:30 pm' as minutes past midnight. */
export function parseClock(text: string): number | null {
  const match = /^\s*(\d{1,2})(?:[:. ]?(\d{2}))?\s*(am|pm)?\s*$/i.exec(text);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2] ?? 0);
  const half = match[3]?.toLowerCase();
  if (half) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === 'pm' ? 12 : 0);
  }
  return h < 24 && m < 60 ? h * 60 + m : null;
}

/** '2001-03-04' → 'Mar 4' */
export function birthday(dob: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(Date.parse(`${dob}T00:00:00Z`));
}

/** 'today', 'yesterday', '12 days ago' */
export function daysAgo(date: string, today: string): string {
  const n = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
  if (n <= 0) return 'today';
  return n === 1 ? 'yesterday' : `${String(n)} days ago`;
}

/** The Monday of the week the date is in. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
