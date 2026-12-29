import { htmlToText } from '../domain/text.js';
import type { Source } from '../domain/types.js';
import type { Detail, JobBoard, Listing, Posting } from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, str } from './parse.js';

type Eightfold = Extract<Source, { kind: 'eightfold' }>;

const MAX = 200;

export class EightfoldBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(source: Source): Promise<Listing> {
    const s = source as Eightfold;
    const postings: Posting[] = [];
    let total = 0;
    for (let start = 0; start < MAX; start += 10) {
      const url = `https://${s.host}/api/pcsx/search?domain=${encodeURIComponent(s.domain)}&query=software%20engineer&location=India&start=${String(start)}&sort_by=timestamp`;
      const data = obj(obj(await this.http.json(url, { service: 'eightfold' }))['data']);
      const found = expectList(data['positions'], "Eightfold's feed");
      total = Number(data['count']) || total;
      for (const value of found) {
        const j = obj(value);
        const path = str(j['positionUrl']);
        const link = new URL(path || `/careers/job/${str(j['id'])}`, `https://${s.host}`).href;
        const posted = Number(j['postedTs']);
        postings.push({
          externalId: str(j['id']),
          title: str(j['name']),
          location: arr(j['locations']).map(str).join(' / '),
          url: link,
          applyUrl: link,
          description: null,
          postedAt: posted ? date(posted * 1000) : null,
          salaryText: null,
          version: null,
        });
      }
      if (found.length < 10 || postings.length >= total) break;
    }
    return { postings, total, complete: postings.length >= total };
  }

  async detail(source: Source, posting: Posting): Promise<Detail> {
    const s = source as Eightfold;
    const url = `https://${s.host}/api/pcsx/position_details?position_id=${encodeURIComponent(posting.externalId)}&domain=${encodeURIComponent(s.domain)}`;
    const data = obj(obj(await this.http.json(url, { service: 'eightfold' }))['data']);
    if (!data['jobDescription']) throw new Error("Eightfold's job page has changed");
    return { description: htmlToText(str(data['jobDescription'])) };
  }
}
