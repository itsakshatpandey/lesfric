import { INDIA } from '../domain/place.js';
import { htmlToText } from '../domain/text.js';
import type { Source } from '../domain/types.js';
import {
  pastSince,
  type Detail,
  type JobBoard,
  type Listing,
  type ListOptions,
  type Posting,
} from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, str, type Raw } from './parse.js';

type Workday = Extract<Source, { kind: 'workday' }>;

const host = (s: Workday) => `https://${s.tenant}.wd${String(s.host)}.myworkdayjobs.com`;
const base = (s: Workday) =>
  `${host(s)}/wday/cxs/${encodeURIComponent(s.tenant)}/${encodeURIComponent(s.site)}`;

const PAGE = 20;
const MAX = 300;

/** "Posted 3 Days Ago". The list gives no more than that, and stops counting at 30. */
function postedOn(label: string): Date | null {
  const days = /today/i.test(label)
    ? 0
    : /yesterday/i.test(label)
      ? 1
      : /30\+/.test(label)
        ? 31
        : Number(/(\d+) days?/i.exec(label)?.[1] ?? NaN);
  return Number.isNaN(days) ? null : new Date(Date.now() - days * 86_400_000);
}

/** The India values of every facet, however deeply they are nested. */
function indiaFacet(facets: unknown[]): Record<string, string[]> | null {
  const hits: { parameter: string; descriptor: string; id: string }[] = [];
  const walk = (values: unknown[], parameter: string) => {
    for (const value of values) {
      const v = obj(value);
      const own = str(v['facetParameter']) || parameter;
      if (Array.isArray(v['values'])) walk(v['values'] as unknown[], own);
      else if (str(v['id']) && INDIA.test(str(v['descriptor']))) {
        hits.push({ parameter, descriptor: str(v['descriptor']), id: str(v['id']) });
      }
    }
  };
  walk(facets, '');
  const country = hits.find((h) => h.descriptor === 'India');
  const chosen = country ? [country] : hits;
  if (!chosen.length) return null;
  // Facets narrow each other, so only one kind is used.
  const parameter = (chosen[0] as { parameter: string }).parameter;
  return { [parameter]: chosen.filter((h) => h.parameter === parameter).map((h) => h.id) };
}

export class WorkdayBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  private page(
    s: Workday,
    appliedFacets: object,
    offset: number,
    searchText: string,
  ): Promise<Raw> {
    return this.http
      .json(`${base(s)}/jobs`, {
        service: 'workday',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appliedFacets, limit: PAGE, offset, searchText }),
      })
      .then(obj);
  }

  async list(source: Source, options?: ListOptions): Promise<Listing> {
    const s = source as Workday;
    const first = await this.page(s, {}, 0, '');
    const facets = indiaFacet(expectList(first['facets'], "Workday's feed"));
    const all = Number(first['total']) || 0;
    if (!facets) return { postings: [], total: all, complete: true };
    const postings: Posting[] = [];
    let total = 0;
    for (let offset = 0; offset < MAX; offset += PAGE) {
      const data = await this.page(s, facets, offset, '');
      if (offset === 0) total = Number(data['total']) || 0;
      const found = expectList(data['jobPostings'], "Workday's feed");
      const before = postings.length;
      for (const value of found) {
        const j = obj(value);
        const path = str(j['externalPath']);
        if (!path) continue;
        const location = str(j['locationsText']);
        const url = `${host(s)}/${encodeURIComponent(s.site)}${path}`;
        postings.push({
          externalId: path,
          title: str(j['title']),
          location: INDIA.test(location) ? location : `India (${location || 'place not given'})`,
          url,
          applyUrl: `${url}/apply`,
          description: null,
          postedAt: postedOn(str(j['postedOn'])),
          salaryText: null,
          version: null,
        });
      }
      // The list is newest first.
      if (pastSince(postings.slice(before), options?.since)) break;
      if (found.length < PAGE || postings.length >= total) break;
    }
    return { postings, total: all, complete: postings.length >= total };
  }

  async detail(source: Source, posting: Posting): Promise<Detail> {
    const s = source as Workday;
    const path = posting.externalId.split('/').map(encodeURIComponent).join('/');
    const data = obj(await this.http.json(`${base(s)}${path}`, { service: 'workday' }));
    const info = obj(data['jobPostingInfo']);
    if (!info['jobDescription']) throw new Error("Workday's job page has changed");
    const places = [str(info['location']), ...arr(info['additionalLocations']).map(str)];
    const location = places.filter(Boolean).join(' / ');
    return {
      description: htmlToText(str(info['jobDescription'])),
      // The list's own place stays when the detail names no Indian one.
      ...(INDIA.test(location) && { location }),
      title: str(info['title']) || posting.title,
      postedAt: date(info['startDate']),
    };
  }
}
