/** '45m', '12h 05m' */
export function hoursText(minutes: number): string {
  if (minutes < 60) return `${String(minutes)}m`;
  const m = minutes % 60;
  return `${String(Math.floor(minutes / 60))}h${m ? ` ${String(m).padStart(2, '0')}m` : ''}`;
}
