import type { BoardPosting } from '../../ports.js';
import { str } from '../parse.js';

export const posting = (
  p: Partial<BoardPosting> & { externalId: string; url: string },
): BoardPosting => ({
  company: '',
  title: '',
  location: 'Remote',
  applyUrl: p.url,
  description: null,
  postedAt: null,
  salaryText: null,
  version: null,
  remote: true,
  ...p,
});

/** A pay range written so that the pay reader can tell its currency. */
export const range = (currency: unknown, min: unknown, max: unknown) =>
  Number(min) > 0
    ? `${str(currency) || 'USD'} ${str(min)}${Number(max) > 0 ? ` - ${str(max)}` : ''}`
    : null;
