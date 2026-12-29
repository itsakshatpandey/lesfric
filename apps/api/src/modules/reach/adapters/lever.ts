import { htmlToText, tidy } from '../domain/text.js';
import type { Source } from '../domain/types.js';
import type { Detail, JobBoard, Listing, Posting } from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, str } from './parse.js';

export class LeverBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(source: Source): Promise<Listing> {
    const { site } = source as Extract<Source, { kind: 'lever' }>;
    const url = `https://api.lever.co/v0/postings/${encodeURIComponent(site)}?mode=json`;
    const data = await this.http.json(url, { service: 'lever' });
    const postings = expectList(data, "Lever's feed").map((value): Posting => {
      const j = obj(value);
      const categories = obj(j['categories']);
      const places = arr(categories['allLocations']).map(str);
      const location = [...new Set([str(categories['location']), ...places])].filter(Boolean);
      const lists = arr(j['lists']).map((l) => {
        const list = obj(l);
        return `${str(list['text'])}\n${htmlToText(str(list['content']))}`;
      });
      const range = obj(j['salaryRange']);
      return {
        externalId: str(j['id']),
        title: str(j['text']),
        location: location.join(' / '),
        url: str(j['hostedUrl']),
        applyUrl: str(j['applyUrl']) || str(j['hostedUrl']),
        description: tidy(
          [str(j['descriptionPlain']), ...lists, str(j['additionalPlain'])].join('\n\n'),
        ),
        postedAt: date(j['createdAt']),
        salaryText: range['min']
          ? `${str(range['currency'])} ${str(range['min'])} - ${str(range['max'])}`
          : null,
        version: null,
        remote: str(j['workplaceType']) === 'remote',
      };
    });
    return { postings, total: postings.length, complete: true };
  }

  detail(): Promise<Detail> {
    return Promise.resolve({});
  }
}
