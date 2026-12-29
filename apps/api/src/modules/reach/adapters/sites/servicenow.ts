import { decodeEntities, htmlToText } from '../../domain/text.js';
import type { Detail, JobBoard, ListOptions, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';

const PER_CHECK = 40;
const ADDRESS =
  /<loc>\s*(https:\/\/careers\.servicenow\.com\/jobs\/([^/<]+)\/([^/<]+)\/?)\s*<\/loc>\s*(?:<lastmod>([^<]*))?/g;

export function readServiceNow(html: string, url: string, id: string): Posting {
  const title = /<meta property="og:title" content="([^"]*)"/.exec(html)?.[1];
  const h1 = html.indexOf('<h1');
  const article = /<article[^>]*class="[^"]*cms-content[^"]*"[^>]*>([\s\S]*?)<\/article>/.exec(
    html,
  )?.[1];
  if (!title || h1 < 0 || !article) throw new Error("ServiceNow's page has changed");
  // The first line after the heading is the place.
  const after = html.slice(html.indexOf('</h1>', h1) + 5, h1 + 5000);
  const lines = htmlToText(after.replace(/<\/?[a-z]+\b[^>]*>/gi, '\n'))
    .split('\n')
    .filter(Boolean);
  const remote = lines.slice(0, 6).includes('Remote');
  return {
    externalId: id,
    title: decodeEntities(title),
    location: lines[0] ?? '',
    url,
    applyUrl: url,
    description: htmlToText(article),
    postedAt: null,
    salaryText: null,
    version: null,
    remote,
  };
}

export class ServiceNowBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(_source: unknown, options?: ListOptions): Promise<Listing> {
    const service = 'servicenow';
    const xml = await this.http.text('https://careers.servicenow.com/sitemap.xml', { service });
    const pages = [...xml.matchAll(ADDRESS)].map((m) => ({
      url: m[1] ?? '',
      id: m[2] ?? '',
      title: (m[3] ?? '').replace(/-/g, ' '),
      lastmod: m[4] ?? '',
    }));
    if (!pages.length) throw new Error("ServiceNow's sitemap has changed");
    const seen = (await options?.seen.get(service)) ?? new Map<string, string>();
    const due = pages
      .filter((p) => options?.titleFits(p.title) !== false && seen.get(p.url) !== p.lastmod)
      .sort((a, b) => b.lastmod.localeCompare(a.lastmod))
      .slice(0, PER_CHECK);
    const postings: Posting[] = [];
    const read: typeof due = [];
    let failed = 0;
    for (const page of due) {
      try {
        const html = await this.http.text(page.url, { service });
        postings.push(readServiceNow(html, page.url, page.id));
        read.push(page);
      } catch (err) {
        if (++failed > 5) throw err;
      }
    }
    await options?.seen.put(service, read);
    return { postings, total: pages.length, complete: true, present: pages.map((p) => p.id) };
  }

  detail(): Promise<Detail> {
    return Promise.resolve({});
  }
}
