import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { date, expectList, obj, str } from '../parse.js';
import { posting } from './posting.js';

const PHRASES = ['software engineer', 'software developer', 'sde'];

/** Adzuna's licensed listings reach companies whose own sites can't be read. */
export class Adzuna implements Aggregator {
  readonly name = 'adzuna';
  readonly origin = 'adzuna';
  readonly everyHours = 6;

  constructor(
    private readonly http: Http,
    private readonly appId: string,
    private readonly appKey: string,
  ) {}

  async read(): Promise<BoardPosting[]> {
    const out = new Map<string, BoardPosting>();
    for (const phrase of PHRASES) {
      for (let page = 1; page <= 2; page++) {
        const query = new URLSearchParams({
          app_id: this.appId,
          app_key: this.appKey,
          results_per_page: '50',
          max_days_old: '3',
          sort_by: 'date',
          what_phrase: phrase,
        });
        const url = `https://api.adzuna.com/v1/api/jobs/in/search/${String(page)}?${query.toString()}`;
        const data = obj(await this.http.json(url, { service: 'adzuna' }));
        const results = expectList(data['results'], "Adzuna's feed");
        for (const value of results) {
          const j = obj(value);
          const id = str(j['id']);
          const link = str(j['redirect_url']);
          out.set(
            id,
            posting({
              externalId: `adzuna:${id}`,
              company: str(obj(j['company'])['display_name']),
              title: htmlToText(str(j['title'])),
              location: `${str(obj(j['location'])['display_name'])}, India`,
              remote: false,
              url: link,
              description: htmlToText(str(j['description'])),
              postedAt: date(j['created']),
              // Its salary figures are often guesses, so only the text is trusted.
              salaryText: null,
            }),
          );
        }
        if (results.length < 50) break;
      }
    }
    return [...out.values()];
  }
}
