import { tidy } from '../domain/text.js';
import type { Source } from '../domain/types.js';
import type { Detail, JobBoard, Listing, Posting } from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, str } from './parse.js';

export class AshbyBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(source: Source): Promise<Listing> {
    const { board } = source as Extract<Source, { kind: 'ashby' }>;
    const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`;
    const data = obj(await this.http.json(url, { service: 'ashby' }));
    const postings = expectList(data['jobs'], "Ashby's feed")
      .map(obj)
      .filter((j) => j['isListed'] !== false)
      .map((j): Posting => {
        const location = [
          str(j['location']),
          ...arr(j['secondaryLocations']).map((l) => str(obj(l)['location'])),
        ].filter(Boolean);
        return {
          externalId: str(j['id']),
          title: str(j['title']),
          location: location.join(' / '),
          url: str(j['jobUrl']),
          applyUrl: str(j['applyUrl']) || str(j['jobUrl']),
          description: tidy(str(j['descriptionPlain'])),
          postedAt: date(j['publishedAt']),
          salaryText: str(obj(j['compensation'])['compensationTierSummary']) || null,
          version: null,
          remote: j['isRemote'] === true,
        };
      });
    return { postings, total: postings.length, complete: true };
  }

  detail(): Promise<Detail> {
    return Promise.resolve({});
  }
}
