import { htmlToText, tidy } from '../../domain/text.js';
import type { Detail, JobBoard, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, date, expectList, parseJson, str } from '../parse.js';

const SEARCHES = ['software engineer', 'software', 'data engineer', 'machine learning'];
const PAGE = 'https://www.google.com/about/careers/applications/jobs/results';

/** The jobs inside the page's own data. */
export function readGoogle(html: string): Posting[] {
  const at = html.indexOf("key: 'ds:1'");
  const start = at < 0 ? -1 : html.indexOf('data:', at);
  const end = start < 0 ? -1 : html.indexOf(', sideChannel', start);
  if (end < 0) throw new Error("Google's page has changed");
  const data = expectList(parseJson(html.slice(start + 5, end), "Google's page"), "Google's page");
  return expectList(data[0] ?? [], "Google's page").map((value): Posting => {
    const j = expectList(value, "Google's page");
    const id = str(j[0]);
    const text = (i: number) => htmlToText(str(arr(j[i])[1]));
    const posted = Number(arr(j[12])[0]);
    if (!id || !str(j[1])) throw new Error("Google's page has changed");
    return {
      externalId: id,
      title: str(j[1]),
      location: arr(j[9])
        .map((p) => str(arr(p)[0]))
        .filter(Boolean)
        .join(' / '),
      url: `${PAGE}/${encodeURIComponent(id)}`,
      applyUrl: `${PAGE}/${encodeURIComponent(id)}`,
      description: tidy(
        [text(10), 'Responsibilities', text(3), 'Qualifications', text(4)].join('\n'),
      ),
      postedAt: posted ? date(posted * 1000) : null,
      salaryText: null,
      version: null,
    };
  });
}

export class GoogleBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(): Promise<Listing> {
    const found = new Map<string, Posting>();
    let failed: unknown;
    let read = 0;
    for (const q of SEARCHES) {
      // The results page is allowed by robots.txt, but `page=` is not.
      const url = `${PAGE}/?location=India&target_level=EARLY&q=${encodeURIComponent(q)}&sort_by=date`;
      try {
        const page = readGoogle(await this.http.text(url, { service: 'google' }));
        read++;
        for (const p of page) found.set(p.externalId, p);
      } catch (err) {
        // One search without a list of jobs must not lose what the others found.
        failed = err;
      }
    }
    if (!read) throw failed;
    return { postings: [...found.values()], total: found.size, complete: false };
  }

  detail(): Promise<Detail> {
    return Promise.resolve({});
  }
}
