import { htmlToText, tidy } from '../../domain/text.js';
import type { Detail, JobBoard, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';
import { date, expectList, obj, str } from '../parse.js';

export class AmazonBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(): Promise<Listing> {
    const found = new Map<string, Posting>();
    let hits = 0;
    let offset = 0;
    for (; offset < 500; offset += 100) {
      const url = `https://www.amazon.jobs/en/search.json?normalized_country_code%5B%5D=IND&category%5B%5D=software-development&result_limit=100&sort=recent&offset=${String(offset)}`;
      const data = obj(await this.http.json(url, { service: 'amazon' }));
      const jobs = expectList(data['jobs'], "Amazon's feed");
      hits = Number(data['hits']) || hits;
      for (const value of jobs) {
        const j = obj(value);
        const id = str(j['id_icims']);
        const link = `https://www.amazon.jobs${str(j['job_path'])}`;
        found.set(id, {
          externalId: id,
          title: str(j['title']),
          location: str(j['normalized_location']) || str(j['location']),
          url: link,
          applyUrl: link,
          description: tidy(
            [
              htmlToText(str(j['description'])),
              'Basic qualifications',
              htmlToText(str(j['basic_qualifications'])),
              'Preferred qualifications',
              htmlToText(str(j['preferred_qualifications'])),
            ].join('\n'),
          ),
          postedAt: date(j['posted_date']),
          salaryText: null,
          version: null,
        });
      }
      if (jobs.length < 100 || offset + 100 >= hits) break;
    }
    // Pages overlap, so a full read can still hold fewer than `hits`.
    return { postings: [...found.values()], total: hits, complete: hits <= 500 };
  }

  detail(): Promise<Detail> {
    return Promise.resolve({});
  }
}
