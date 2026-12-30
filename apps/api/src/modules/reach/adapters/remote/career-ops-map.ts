import { keyOf } from '../../domain/intake.js';
import { parseLink } from '../../domain/links.js';
import { TOP_TO_SEARCH } from '../../domain/top.js';
import type { Aggregator, BoardPosting, Detail, JobBoard, SeenStore } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, date, expectList, obj, str, type Raw } from '../parse.js';
import { posting } from './posting.js';

const URL_ = 'https://mcp.career-ops.org/mcp';
/** Every word must be in the title, so each way of naming the job is its own search. */
const SEARCHES = [
  'software engineer',
  'software developer',
  'software development engineer',
  'sde',
  'associate engineer',
  'graduate engineer',
  'engineer trainee',
  'early careers',
  'new grad',
  'campus',
  'backend engineer',
  'full stack',
  'java developer',
  'data engineer',
  'machine learning engineer',
  'ai engineer',
  'devops engineer',
  'technical staff',
];
const PER_PAGE = 50;
const PAGES = 2;
const MAX_REQUESTS = 30;
const FIRST_DAYS = 14;
const DAY = 86_400_000;

/**
 * The career-ops Map: a free index of employers' own job boards (career-ops.org/map). It
 * reaches companies that Reach can't or doesn't read. Only job words, India and a date are sent.
 */
export class CareerOpsMap implements Aggregator {
  readonly name = 'map';
  readonly origin = 'map';
  // It is rebuilt once a day.
  readonly everyHours = 8;

  constructor(
    private readonly http: Http,
    private readonly boards: JobBoard,
  ) {}

  private async search(args: object): Promise<Raw> {
    const data = obj(
      await this.http.json(URL_, {
        service: 'map',
        method: 'POST',
        headers: { 'content-type': 'application/json', 'mcp-protocol-version': '2025-06-18' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: 'search_postings',
            arguments: { limit: PER_PAGE, countries: ['IN'], ...args },
          },
        }),
      }),
    );
    const found = obj(obj(data['result'])['structuredContent']);
    if (found['paused'] === true) throw new Error('The career-ops Map is paused for now');
    return found;
  }

  async read(seen: SeenStore): Promise<BoardPosting[]> {
    const last = (await seen.get(this.name)).get('since');
    const now = Date.now();
    // A day of overlap, since the index is built in the past.
    const since = new Date(last ? Date.parse(last) - DAY : now - FIRST_DAYS * DAY);
    const first_seen_since = `${since.toISOString().slice(0, 19)}Z`;
    const out = new Map<string, BoardPosting>();
    const names = Array.from({ length: Math.ceil(TOP_TO_SEARCH.length / 10) }, (_, i) =>
      TOP_TO_SEARCH.slice(i * 10, i * 10 + 10),
    );
    const searches: object[] = [
      ...names.map((employers) => ({ query: 'engineer', employers })),
      ...names.map((employers) => ({ query: 'developer', employers })),
      ...SEARCHES.map((query) => ({ query })),
    ];
    let requests = 0;
    for (const search of searches) {
      let cursor = '';
      for (let page = 0; page < PAGES && requests < MAX_REQUESTS; page++) {
        requests++;
        const data = await this.search({ ...search, first_seen_since, ...(cursor && { cursor }) });
        for (const value of expectList(data['results'], 'The career-ops Map')) {
          const job = read(obj(value));
          if (!job) continue;
          // One opening is often listed once for each city.
          const key = keyOf(job.company, job.title);
          const same = out.get(key);
          if (!same) out.set(key, job);
          else if (!same.location.includes(job.location)) {
            same.location = `${same.location} / ${job.location}`.slice(0, 300);
          }
        }
        cursor = str(data['next_cursor']);
        if (!cursor) break;
      }
    }
    await seen.put(this.name, [{ url: 'since', lastmod: new Date(now).toISOString() }]);
    return [...out.values()];
  }

  /** The Map gives no description, so it is read from the employer's board where Reach can. */
  detail = async (job: BoardPosting): Promise<Detail> => {
    const link = parseLink(job.url);
    if (!link?.externalId) return {};
    const { source, externalId } = link;
    try {
      if (source.kind === 'lever' || source.kind === 'ashby') {
        const { postings } = await this.boards.list(source);
        const found = postings.find((p) => p.externalId === externalId);
        return found
          ? { description: found.description, postedAt: found.postedAt ?? job.postedAt }
          : {};
      }
      const found = await this.boards.detail(source, { ...job, externalId });
      return {
        ...(found.description && { description: found.description }),
        ...(found.questions && { questions: found.questions }),
        postedAt: found.postedAt ?? job.postedAt,
      };
    } catch {
      // The job is still worth showing, with a link to the full text.
      return {};
    }
  };
}

function read(card: Raw): BoardPosting | null {
  const id = str(card['id']);
  const url = str(card['url']);
  const title = str(card['title']);
  const inIndia = arr(obj(card['read'])['places']).some((p) => str(obj(p)['country']) === 'IN');
  const places = arr(card['locations']).map(str).filter(Boolean);
  if (!id || !title || !url.startsWith('https://') || !places.length) return null;
  const location = places.join(' / ').slice(0, 300);
  // The index sometimes takes one country's Punjab for the other's.
  if (/\b(pakistan|lahore|karachi|islamabad)\b/i.test(location)) return null;
  if (!inIndia && !/\bindia\b|, IN\b/i.test(location)) return null;
  const job = posting({
    externalId: `map:${id}`,
    company: str(obj(card['employer'])['name']),
    title,
    location: /\bindia\b/i.test(location) ? location : `${location}, India`,
    remote: false,
    url,
    postedAt: date(card['posted_on']),
  });
  const firstSeenAt = date(card['first_seen_at']);
  return firstSeenAt ? { ...job, firstSeenAt } : job;
}
