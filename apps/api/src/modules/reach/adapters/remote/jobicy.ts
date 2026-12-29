import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { date, expectList, obj, str } from '../parse.js';
import { posting, range } from './posting.js';

export class Jobicy implements Aggregator {
  readonly name = 'jobicy';
  readonly origin = 'jobicy';
  readonly everyHours = 6;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const url = 'https://jobicy.com/api/v2/remote-jobs?count=50&geo=apac&industry=dev';
    const data = obj(await this.http.json(url, { service: 'jobicy' }));
    return expectList(data['jobs'], "Jobicy's feed")
      .map(obj)
      .map((j) =>
        posting({
          externalId: `jobicy:${str(j['id'])}`,
          company: str(j['companyName']),
          title: htmlToText(str(j['jobTitle'])),
          location: str(j['jobGeo']) || 'Remote',
          url: str(j['url']),
          description: htmlToText(str(j['jobDescription'])),
          postedAt: date(j['pubDate']),
          salaryText: range(j['salaryCurrency'], j['salaryMin'], j['salaryMax']),
        }),
      );
  }
}
