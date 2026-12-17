/** The average tone of each day that has feelings, oldest first. Days without any are left out. */
export function dailyMood(
  feelings: readonly { day: string; tone: number }[],
): { day: string; average: number; count: number }[] {
  const days = new Map<string, { sum: number; count: number }>();
  for (const { day, tone } of feelings) {
    const d = days.get(day) ?? { sum: 0, count: 0 };
    days.set(day, { sum: d.sum + tone, count: d.count + 1 });
  }
  return [...days]
    .map(([day, { sum, count }]) => ({ day, average: sum / count, count }))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
}
