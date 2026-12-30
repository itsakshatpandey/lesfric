import { htmlToText } from '../../domain/text.js';
import type { Detail, JobBoard, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, expectList, obj, parseJson, str } from '../parse.js';
import { jobPosting } from './ld.js';

const HOME = 'https://www.deshawindia.com/careers';

export function readDeShaw(html: string): Posting[] {
  const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!json) throw new Error("D. E. Shaw's page has changed");
  const props = obj(obj(obj(parseJson(json, "D. E. Shaw's page"))['props'])['pageProps']);
  return expectList(props['regularJobs'], "D. E. Shaw's page").map((value): Posting => {
    const j = obj(obj(value)['data'] ?? value);
    const offices = arr(j['office'])
      .map((o) => str(obj(o)['name']))
      .filter(Boolean);
    const path = str(j['jobUrl']) || str(obj(j['data'])['jobUrl']);
    const url = `${HOME}/${encodeURIComponent(path)}`;
    return {
      externalId: str(j['id']),
      title: str(j['displayName']),
      location: [offices.join(' / '), 'India'].filter(Boolean).join(', '),
      url,
      applyUrl: url,
      description: null,
      postedAt: null,
      salaryText: null,
      version: null,
    };
  });
}

export class DeShawBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(): Promise<Listing> {
    const postings = readDeShaw(await this.http.text(HOME, { service: 'deshaw' }));
    return { postings, total: postings.length, complete: true };
  }

  async detail(_source: unknown, posting: Posting): Promise<Detail> {
    const job = jobPosting(await this.http.text(posting.url, { service: 'deshaw' }));
    if (!job) throw new Error("D. E. Shaw's job page has changed");
    return { description: htmlToText(str(job['description'])) };
  }
}
