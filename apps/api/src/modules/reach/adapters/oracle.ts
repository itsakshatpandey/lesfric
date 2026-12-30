import { htmlToText, tidy } from '../domain/text.js';
import type { Source } from '../domain/types.js';
import {
  pastSince,
  type Detail,
  type JobBoard,
  type Listing,
  type ListOptions,
  type Posting,
} from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, str, type Raw } from './parse.js';

type Oracle = Extract<Source, { kind: 'oracle' }>;

const api = (s: Oracle, name: string) =>
  `https://${s.host}/hcmRestApi/resources/latest/${name}?onlyData=true`;
const PAGE = 25;
const MAX = 200;

export class OracleBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  private async search(s: Oracle, extra: string): Promise<Raw> {
    const url = `${api(s, 'recruitingCEJobRequisitions')}&expand=requisitionList,locationsFacet&finder=findReqs;siteNumber=${encodeURIComponent(s.site)},facetsList=LOCATIONS,limit=${String(PAGE)},sortBy=POSTING_DATES_DESC${extra}`;
    const data = obj(await this.http.json(url, { service: 'oracle' }));
    return obj(expectList(data['items'], "Oracle's feed")[0]);
  }

  async list(source: Source, options?: ListOptions): Promise<Listing> {
    const s = source as Oracle;
    const first = await this.search(s, '');
    const all = Number(first['TotalJobsCount']) || 0;
    const india = arr(first['locationsFacet'])
      .map(obj)
      .find((l) => str(l['Name']) === 'India');
    if (!india) return { postings: [], total: all, complete: true };
    const postings: Posting[] = [];
    let total = 0;
    for (let offset = 0; offset < MAX; offset += PAGE) {
      const data = await this.search(
        s,
        `,keyword=software%20engineer,locationId=${encodeURIComponent(str(india['Id']))},offset=${String(offset)}`,
      );
      total = Number(data['TotalJobsCount']) || total;
      const found = expectList(data['requisitionList'], "Oracle's feed");
      const before = postings.length;
      for (const value of found) {
        const j = obj(value);
        const id = str(j['Id']);
        const url = `https://${s.host}/hcmUI/CandidateExperience/en/sites/${encodeURIComponent(s.site)}/job/${encodeURIComponent(id)}`;
        postings.push({
          externalId: id,
          title: str(j['Title']),
          location: str(j['PrimaryLocation']),
          url,
          applyUrl: url,
          description: null,
          postedAt: date(j['PostedDate']),
          salaryText: null,
          version: null,
        });
      }
      if (pastSince(postings.slice(before), options?.since)) break;
      if (found.length < PAGE || postings.length >= total) break;
    }
    return { postings, total: all, complete: postings.length >= total };
  }

  async detail(source: Source, posting: Posting): Promise<Detail> {
    const s = source as Oracle;
    const url = `${api(s, 'recruitingCEJobRequisitionDetails')}&expand=all&finder=ById;Id=%22${encodeURIComponent(posting.externalId)}%22,siteNumber=${encodeURIComponent(s.site)}`;
    const data = obj(await this.http.json(url, { service: 'oracle' }));
    const j = obj(expectList(data['items'], "Oracle's job page")[0]);
    return {
      description: tidy(
        [
          htmlToText(str(j['ExternalDescriptionStr'])),
          htmlToText(str(j['ExternalResponsibilitiesStr'])),
          htmlToText(str(j['ExternalQualificationsStr'])),
        ].join('\n\n'),
      ),
    };
  }
}
