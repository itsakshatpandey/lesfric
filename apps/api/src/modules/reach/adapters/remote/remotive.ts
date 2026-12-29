import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { date, expectList, obj, str } from '../parse.js';
import { posting } from './posting.js';

export class Remotive implements Aggregator {
  readonly name = 'remotive';
  readonly origin = 'remotive';
  readonly everyHours = 6;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const url = 'https://remotive.com/api/remote-jobs?category=software-dev';
    const data = obj(await this.http.json(url, { service: 'remotive' }));
    return expectList(data['jobs'], "Remotive's feed")
      .map(obj)
      .map((j) =>
        posting({
          externalId: `remotive:${str(j['id'])}`,
          company: str(j['company_name']),
          title: str(j['title']),
          location: str(j['candidate_required_location']) || 'Remote',
          url: str(j['url']),
          description: htmlToText(str(j['description'])),
          postedAt: date(j['publication_date']),
          salaryText: str(j['salary']) || null,
        }),
      );
  }
}
