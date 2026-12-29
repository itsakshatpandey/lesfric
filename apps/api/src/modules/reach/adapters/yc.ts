import { decodeEntities, htmlToText } from '../domain/text.js';
import type { Aggregator, BoardPosting, Detail, SeenStore } from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, parseJson, str, type Raw } from './parse.js';

const SITE = 'https://www.ycombinator.com';
const PER_CHECK = 15;
const YEAR_MS = 365 * 86_400_000;

/** The data YC's pages carry in one attribute. */
export function pageProps(html: string): Raw {
  const data = / data-page="([^"]*)"/.exec(html)?.[1];
  if (!data) throw new Error("YC's page has changed");
  return obj(obj(parseJson(decodeEntities(data), "YC's page"))['props']);
}

const absolute = (url: string) => new URL(url || '/jobs', SITE).href;

function posting(value: unknown, company?: string): BoardPosting | null {
  const j = obj(value);
  const id = str(j['id']);
  const title = str(j['title']);
  const role = str(j['role']);
  if (!id || !title || (role && role !== 'eng' && !/engineer|developer/i.test(title))) return null;
  const active = str(j['lastActive']);
  const when = Date.parse(active);
  if (/year/i.test(active) || (!Number.isNaN(when) && Date.now() - when > YEAR_MS)) return null;
  const url = absolute(str(j['url']));
  return {
    externalId: `yc:${id}`,
    company: str(j['companyName']) || company || '',
    title,
    location: str(j['location']),
    url,
    // Applying needs a YC account, so the button opens the job page.
    applyUrl: url,
    description: null,
    postedAt: date(j['createdAt']),
    salaryText: str(j['salaryRange']) || null,
    version: null,
    remote: /remote/i.test(str(j['location'])),
    yc: {
      batch: str(j['companyBatchName']),
      oneLiner: str(j['companyOneLiner']),
      visa: str(j['visa']),
      minExperience: str(j['minExperience']),
    },
  };
}

async function detail(http: Http, job: BoardPosting): Promise<Detail> {
  const props = pageProps(await http.text(job.url, { service: 'yc' }));
  const found = obj(props['job'] ?? props['jobPosting']);
  const parts = ['description', 'interviewProcess', 'hiringDescription']
    .map((key) => htmlToText(str(found[key])))
    .filter(Boolean);
  if (!parts.length) throw new Error("YC's job page has changed");
  return { description: parts.join('\n\n') };
}

/** The two role pages YC keeps for India and remote work. */
export class YcRoles implements Aggregator {
  readonly name = 'ycRoles';
  readonly origin = 'yc';
  readonly everyHours = 3;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const out: BoardPosting[] = [];
    for (const where of ['india', 'remote']) {
      const url = `${SITE}/jobs/role/software-engineer/${where}`;
      const props = pageProps(await this.http.text(url, { service: 'yc' }));
      for (const value of expectList(props['jobPostings'], "YC's page")) {
        const job = posting(value);
        if (job) out.push(job);
      }
    }
    return out;
  }

  detail = (job: BoardPosting) => detail(this.http, job);
}

/** A few company pages a check, which covers every hiring company in a few days. */
export class YcCompanies implements Aggregator {
  readonly name = 'ycCompanies';
  readonly origin = 'yc';
  readonly everyHours = 0;
  private list: { at: number; slugs: { slug: string; name: string }[] } | null = null;

  constructor(private readonly http: Http) {}

  private async companies() {
    if (this.list && Date.now() - this.list.at < 86_400_000) return this.list.slugs;
    const url = 'https://yc-oss.github.io/api/companies/hiring.json';
    const data = await this.http.json(url, { service: 'yc-list' });
    const slugs = expectList(data, "YC's company list")
      .map(obj)
      .filter((c) => /India|Remote/.test(JSON.stringify([c['regions'], c['all_locations']])))
      .map((c) => ({ slug: str(c['slug']), name: str(c['name']) }))
      .filter((c) => /^[a-z0-9-]{1,100}$/i.test(c.slug));
    this.list = { at: Date.now(), slugs };
    return slugs;
  }

  async read(seen: SeenStore): Promise<BoardPosting[]> {
    const read = await seen.get(this.name);
    const due = [...(await this.companies())]
      .sort((a, b) => (read.get(a.slug) ?? '').localeCompare(read.get(b.slug) ?? ''))
      .slice(0, PER_CHECK);
    const out: BoardPosting[] = [];
    const done: { url: string; lastmod: string }[] = [];
    let failed = 0;
    for (const company of due) {
      try {
        const url = `${SITE}/companies/${company.slug}/jobs`;
        const props = pageProps(await this.http.text(url, { service: 'yc' }));
        for (const value of arr(props['jobPostings'])) {
          const job = posting(value, company.name);
          if (job) out.push(job);
        }
        done.push({ url: company.slug, lastmod: new Date().toISOString() });
      } catch (err) {
        if (++failed > 3) throw err;
      }
    }
    await seen.put(this.name, done);
    return out;
  }

  detail = (job: BoardPosting) => detail(this.http, job);
}
