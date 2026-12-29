export const feelingSwatches = [
  '#7f9f74',
  '#5f9e9a',
  '#6f8fb5',
  '#9283b5',
  '#bf7a8a',
  '#d9787c',
  '#c9855f',
  '#c3a15c',
  '#a38b73',
  '#7c8591',
  '#4f6d7a',
  '#2b2b2b',
];

export const tones = [
  { value: -4, label: 'Awful' },
  { value: -3, label: 'Bad' },
  { value: -2, label: 'Low' },
  { value: -1, label: 'Meh' },
  { value: 0, label: 'Neutral' },
  { value: 1, label: 'Okay' },
  { value: 2, label: 'Good' },
  { value: 3, label: 'Great' },
  { value: 4, label: 'Amazing' },
];

/** A tone as a number: +2, 0, −3. */
export function toneNumber(tone: number): string {
  return tone > 0 ? `+${String(tone)}` : String(tone).replace('-', '−');
}

/** The nearest word for an average tone. */
export function toneLabel(average: number): string {
  return tones.find((t) => t.value === Math.round(average))?.label ?? 'Neutral';
}

/** Offered while the user has no feelings of their own yet. */
export const starterFeelings = [
  { name: 'Joy', color: '#c3a15c', tone: 4 },
  { name: 'Nice', color: '#7f9f74', tone: 2 },
  { name: 'At ease', color: '#5f9e9a', tone: 2 },
  { name: 'Grateful', color: '#9283b5', tone: 4 },
  { name: 'Neutral', color: '#7c8591', tone: 0 },
  { name: 'Awkward', color: '#bf7a8a', tone: -2 },
  { name: 'Drained', color: '#6f8fb5', tone: -2 },
  { name: 'Irritated', color: '#c9855f', tone: -4 },
  { name: 'Hurt', color: '#d9787c', tone: -4 },
];
