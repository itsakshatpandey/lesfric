import type { StatSection } from '@lesfric/contracts';

export const topics = [
  'overview',
  'time',
  'focus',
  'feelings',
  'people',
  'ranking',
  'goals',
  'notes',
] as const;
export type Topic = (typeof topics)[number];

/** Which part of the server's patterns each topic shows. */
export const sections: Record<Topic, StatSection> = {
  overview: 'reflect',
  time: 'chronicle',
  focus: 'focus',
  feelings: 'capture',
  people: 'connect',
  ranking: 'ranking',
  goals: 'commit',
  notes: 'record',
};
