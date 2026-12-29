import { CATALOGUE } from './catalogue.data.js';
import { normaliseCompany } from './text.js';
import type { CatalogueEntry, Company } from './types.js';

export type NewCompany = Omit<Company, 'id'>;

export function fromCatalogue(entry: CatalogueEntry): NewCompany {
  return {
    name: entry.name,
    group: entry.group,
    cadence: entry.cadence,
    payLakh: entry.payLakh ?? null,
    payBasis: entry.payBasis,
    payNote: entry.payNote ?? null,
    source: entry.source,
    careersUrl: entry.careersUrl ?? null,
    enabled: entry.enabled,
    favourite: false,
    lastCheckedAt: null,
    lastOkAt: null,
    lastError: null,
    lastTotal: null,
  };
}

/** Catalogue companies the user doesn't have, by name or by feed. */
export function newStarters(have: readonly Company[]): NewCompany[] {
  const names = new Set(have.map((c) => normaliseCompany(c.name)));
  const feeds = new Set(have.filter((c) => c.source.kind !== 'manual').map(feedOf));
  return CATALOGUE.filter(
    (entry) =>
      !names.has(normaliseCompany(entry.name)) &&
      (entry.source.kind === 'manual' || !feeds.has(feedOf(entry))),
  ).map(fromCatalogue);
}

const feedOf = (c: { source: CatalogueEntry['source'] }) =>
  Object.values(c.source).join('/').toLowerCase();

/** The catalogue's own pay figure, which the user's can be set back to. */
export function cataloguePay(name: string): Pick<Company, 'payLakh' | 'payBasis' | 'payNote'> {
  const entry = CATALOGUE.find((e) => normaliseCompany(e.name) === normaliseCompany(name));
  return {
    payLakh: entry?.payLakh ?? null,
    payBasis: entry?.payBasis ?? 'unknown',
    payNote: entry?.payNote ?? null,
  };
}
