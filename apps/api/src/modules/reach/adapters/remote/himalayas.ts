import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, date, expectList, obj, str } from '../parse.js';
import { posting, range } from './posting.js';

export class Himalayas implements Aggregator {
  readonly name = 'himalayas';
  readonly origin = 'himalayas';
  readonly everyHours = 3;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const out = new Map<string, BoardPosting>();
    for (const q of ['software%20engineer', 'developer']) {
      for (let page = 1; page <= 3; page++) {
        const url = `https://himalayas.app/jobs/api/search?q=${q}&country=IN&seniority=Entry-level&page=${String(page)}`;
        const data = obj(await this.http.json(url, { service: 'himalayas' }));
        const jobs = expectList(data['jobs'], "Himalayas' feed");
        for (const value of jobs) {
          const j = obj(value);
          const link = str(j['applicationLink']) || str(j['guid']);
          const allowed = arr(j['locationRestrictions']).map((l) => str(obj(l)['name'] ?? l));
          const published = Number(j['pubDate']);
          out.set(
            link,
            posting({
              externalId: `himalayas:${str(j['guid']) || link}`,
              company: str(j['companyName']),
              title: str(j['title']),
              location: allowed.length ? `Remote (${allowed.join(', ')})` : 'Remote, Worldwide',
              allowed,
              url: link,
              description: htmlToText(str(j['description'])),
              postedAt: published ? date(published * 1000) : date(j['pubDate']),
              salaryText: range(j['currency'], j['minSalary'], j['maxSalary']),
            }),
          );
        }
        if (jobs.length < 20) break;
      }
    }
    return [...out.values()];
  }
}
