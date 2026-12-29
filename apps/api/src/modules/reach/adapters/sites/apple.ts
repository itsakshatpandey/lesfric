import { htmlToText, tidy } from '../../domain/text.js';
import type { Detail, JobBoard, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, date, expectList, obj, parseJson, str, type Raw } from '../parse.js';

export function readApple(html: string): Raw {
  const marker = 'window.__staticRouterHydrationData = JSON.parse(';
  const at = html.indexOf(marker);
  const end = at < 0 ? -1 : html.indexOf(');</script>', at);
  if (end < 0) throw new Error("Apple's page has changed");
  const inner = parseJson(html.slice(at + marker.length, end), "Apple's page");
  return obj(obj(parseJson(str(inner), "Apple's page"))['loaderData']);
}

export class AppleBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(): Promise<Listing> {
    const found = new Map<string, Posting>();
    let total = 0;
    for (let page = 1; page <= 10; page++) {
      const url = `https://jobs.apple.com/en-in/search?location=india-INDC&key=software%20engineer&page=${String(page)}`;
      const data = obj(readApple(await this.http.text(url, { service: 'apple' }))['search']);
      const results = expectList(data['searchResults'], "Apple's page");
      total = Number(data['totalRecords']) || total;
      for (const value of results) {
        const j = obj(value);
        const id = str(j['positionId']) || str(j['id']);
        const link = `https://jobs.apple.com/en-in/details/${encodeURIComponent(id)}/${encodeURIComponent(str(j['transformedPostingTitle']))}`;
        const places = arr(j['locations'])
          .map((l) => str(obj(l)['name']))
          .filter(Boolean);
        found.set(id, {
          externalId: id,
          title: str(j['postingTitle']),
          // The search is already limited to India.
          location: `${places.join(' / ')}, India`,
          url: link,
          applyUrl: link,
          description: null,
          postedAt: date(j['postDateInGMT']),
          salaryText: null,
          version: null,
        });
      }
      if (results.length < 20 || found.size >= total) break;
    }
    return { postings: [...found.values()], total, complete: found.size >= total };
  }

  async detail(_source: unknown, posting: Posting): Promise<Detail> {
    const data = readApple(await this.http.text(posting.url, { service: 'apple' }));
    const found = obj(obj(data['jobDetails'])['jobsData']);
    const parts = [
      ['', 'jobSummary'],
      ['Description', 'description'],
      ['Responsibilities', 'responsibilities'],
      ['Minimum qualifications', 'minimumQualifications'],
      ['Preferred qualifications', 'preferredQualifications'],
    ].map(([head = '', key = '']) => (found[key] ? `${head}\n${htmlToText(str(found[key]))}` : ''));
    const description = tidy(parts.join('\n'));
    if (!description) throw new Error("Apple's job page has changed");
    return { description };
  }
}
