import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { date, expectList, obj, str } from '../parse.js';
import { posting, range } from './posting.js';

export class RemoteOk implements Aggregator {
  readonly name = 'remoteok';
  readonly origin = 'remoteok';
  readonly everyHours = 6;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const data = await this.http.json('https://remoteok.com/api', { service: 'remoteok' });
    // The first item is a legal notice.
    return expectList(data, "RemoteOK's feed")
      .slice(1)
      .map(obj)
      .map((j) =>
        posting({
          externalId: `remoteok:${str(j['id'])}`,
          company: str(j['company']),
          title: str(j['position']),
          location: str(j['location']) || 'Remote',
          url: str(j['url']),
          description: htmlToText(str(j['description'])),
          postedAt: date(j['date']),
          salaryText: range('USD', j['salary_min'], j['salary_max']),
        }),
      );
  }
}
