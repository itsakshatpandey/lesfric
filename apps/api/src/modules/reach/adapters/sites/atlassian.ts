import { htmlToText } from '../../domain/text.js';
import type { Detail, JobBoard, Listing, Posting } from '../../ports.js';
import type { Http } from '../http.js';

const ROW =
  /<a href="\/company\/careers\/details\/(\d+)"[^>]*>([^<]+)<\/a>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g;

export function readAtlassian(html: string): Posting[] {
  const postings = [...html.matchAll(ROW)].map((m): Posting => {
    const url = `https://www.atlassian.com/company/careers/details/${m[1] ?? ''}`;
    const location = htmlToText(`<p>${m[3] ?? ''}</p>`).replace(/\n/g, ' / ');
    return {
      externalId: m[1] ?? '',
      title: htmlToText(`<p>${m[2] ?? ''}</p>`),
      location,
      url,
      applyUrl: url,
      description: null,
      postedAt: null,
      salaryText: null,
      version: null,
    };
  });
  // Links without rows mean the table has been redrawn.
  if (!postings.length && html.includes('/company/careers/details/')) {
    throw new Error("Atlassian's page has changed");
  }
  if (!postings.length && !/Location<\/th>/.test(html)) {
    throw new Error("Atlassian's page has changed");
  }
  return postings;
}

export class AtlassianBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(): Promise<Listing> {
    const url = 'https://www.atlassian.com/company/careers/all-jobs';
    const postings = readAtlassian(await this.http.text(url, { service: 'atlassian' }));
    // Its job system has had outages, so an empty list closes nothing.
    return { postings, total: postings.length, complete: postings.length > 0 };
  }

  async detail(_source: unknown, posting: Posting): Promise<Detail> {
    const html = await this.http.text(posting.url, { service: 'atlassian' });
    const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
    const start = body.indexOf('</h1>');
    const text = start < 0 ? '' : htmlToText(body.slice(start + 5));
    const from = text.indexOf('Apply for this job');
    if (from < 0) throw new Error("Atlassian's job page has changed");
    const rest = text.slice(from + 'Apply for this job'.length);
    const end = rest.indexOf('Apply for this job');
    return { description: (end > 0 ? rest.slice(0, end) : rest).trim() };
  }
}
