import { htmlToText } from '../../domain/text.js';
import type { Aggregator, BoardPosting } from '../../ports.js';
import type { Http } from '../http.js';
import { decodeEntities } from '../../domain/text.js';
import { date } from '../parse.js';
import { posting } from './posting.js';

export class WeWorkRemotely implements Aggregator {
  readonly name = 'wwr';
  readonly origin = 'wwr';
  readonly everyHours = 6;

  constructor(private readonly http: Http) {}

  async read(): Promise<BoardPosting[]> {
    const url = 'https://weworkremotely.com/categories/remote-programming-jobs.rss';
    const xml = await this.http.text(url, { service: 'wwr' });
    if (!xml.includes('<rss')) throw new Error("We Work Remotely's feed has changed");
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      const item = m[1] ?? '';
      const tag = (name: string) => {
        const value = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item)?.[1] ?? '';
        return value.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '');
      };
      // Titles read "Company: Role".
      const [company = '', ...role] = decodeEntities(tag('title')).split(': ');
      return posting({
        externalId: `wwr:${tag('guid') || tag('link')}`,
        company,
        title: role.join(': ') || company,
        location: decodeEntities(tag('region')) || 'Remote',
        url: tag('link') || tag('guid'),
        description: htmlToText(tag('description')),
        postedAt: date(tag('pubDate')),
      });
    });
  }
}
