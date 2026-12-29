import { htmlToText } from '../../domain/text.js';
import type { Detail, JobBoard, ListOptions, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, date, obj, str } from '../parse.js';
import { jobPosting } from './ld.js';

const PER_CHECK = 60;

export function readUber(html: string, url: string): Posting {
  const job = jobPosting(html);
  if (!job) throw new Error("Uber's page has changed");
  const places = (
    Array.isArray(job['jobLocation']) ? arr(job['jobLocation']) : [job['jobLocation']]
  )
    .map(obj)
    .map((l) => {
      const country = str(obj(l['address'])['addressCountry']);
      return [
        str(l['name']) || str(obj(l['address'])['addressLocality']),
        /^(IN|IND)$/i.test(country) ? 'India' : country,
      ]
        .filter(Boolean)
        .join(', ');
    })
    .filter(Boolean);
  return {
    externalId: /\/jobs\/([^/]+)/.exec(url)?.[1] ?? url,
    title: str(job['title']),
    location: places.join(' / '),
    url,
    applyUrl: url,
    description: htmlToText(str(job['description']).replace(/<head>[\s\S]*?<\/head>/i, '')),
    postedAt: date(job['datePosted']),
    salaryText: null,
    version: null,
  };
}

export class UberBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(_source: unknown, options?: ListOptions): Promise<Listing> {
    const xml = await this.http.text('https://jobs.uber.com/en/jobs/sitemap.xml', {
      service: 'uber',
    });
    const pages = [
      ...xml.matchAll(/<loc>\s*([^<]*\/jobs\/\d+\/?)\s*<\/loc>\s*(?:<lastmod>([^<]*))?/g),
    ].map((m) => ({ url: m[1] ?? '', lastmod: m[2] ?? '' }));
    if (!pages.length) throw new Error("Uber's sitemap has changed");
    const seen = (await options?.seen.get('uber')) ?? new Map<string, string>();
    const due = pages
      .filter((p) => seen.get(p.url) !== p.lastmod)
      .sort((a, b) => b.lastmod.localeCompare(a.lastmod))
      .slice(0, PER_CHECK);
    const postings: Posting[] = [];
    const read: typeof due = [];
    let failed = 0;
    for (const page of due) {
      try {
        postings.push(readUber(await this.http.text(page.url, { service: 'uber' }), page.url));
        read.push(page);
      } catch (err) {
        // One odd page is passed over; many mean the site has changed.
        if (++failed > 5) throw err;
      }
    }
    await options?.seen.put('uber', read);
    return {
      postings,
      total: pages.length,
      complete: true,
      present: pages.map((p) => /\/jobs\/([^/]+)/.exec(p.url)?.[1] ?? p.url),
    };
  }

  detail(): Promise<Detail> {
    return Promise.resolve({});
  }
}
