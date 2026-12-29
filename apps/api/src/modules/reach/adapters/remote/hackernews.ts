import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { arr, date, expectList, obj, str } from '../parse.js';
import { ROLE } from '../../domain/filters.js';
import { INDIA } from '../../domain/place.js';
import { posting } from './posting.js';

/** One comment of "Who is hiring?". The first line reads company | role | place | terms. */
export function readComment(html: string, id: string, at: Date | null): BoardPosting | null {
  const text = htmlToText(html.replace(/<p>/g, '<br>'));
  const top = text.slice(0, 300);
  const wide = /remote/i.test(top) && /worldwide|global|anywhere|apac|\bindia\b/i.test(top);
  if (!wide && !INDIA.test(top)) return null;
  const [company = '', ...parts] = (text.split('\n')[0] ?? '').split('|').map((p) => p.trim());
  if (!company || !parts.length) return null;
  const places = parts.filter(
    (p) => /remote|onsite|hybrid|worldwide|anywhere/i.test(p) || INDIA.test(p),
  );
  return posting({
    externalId: `hackernews:${id}`,
    company: company.slice(0, 120),
    title: (parts.find((p) => ROLE.test(p)) ?? 'Several roles').slice(0, 200),
    location: places.join(' / ').slice(0, 200) || 'Remote',
    remote: /remote/i.test(top),
    url: `https://news.ycombinator.com/item?id=${encodeURIComponent(id)}`,
    description: text,
    postedAt: at,
  });
}

export class HackerNews implements Aggregator {
  readonly name = 'hackernews';
  readonly origin = 'hackernews';
  readonly everyHours = 24;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const service = 'hackernews';
    const search =
      'https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=6';
    const hits = expectList(obj(await this.http.json(search, { service }))['hits'], "HN's search");
    const story = hits.map(obj).find((h) => str(h['title']).startsWith('Ask HN: Who is hiring?'));
    if (!story) return [];
    const url = `https://hn.algolia.com/api/v1/items/${encodeURIComponent(str(story['objectID']))}`;
    const thread = obj(await this.http.json(url, { service }));
    return arr(thread['children']).flatMap((value) => {
      const comment = obj(value);
      const post = readComment(
        str(comment['text']),
        str(comment['id']),
        date(comment['created_at']),
      );
      return post ? [post] : [];
    });
  }
}
