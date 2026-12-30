import type { Source } from './types.js';

export interface Link {
  source: Source;
  /** Null when the link is to a company's list and not one job. */
  externalId: string | null;
}

const SLUG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/;

/** Reads the careers and job links whose feeds Reach can read. */
export function parseLink(value: string): Link | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.toLowerCase();
  let parts: string[];
  try {
    parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  const ok = (v: string | undefined): v is string => !!v && SLUG.test(v);

  if (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io') {
    if (parts[0] === 'embed') {
      const board = url.searchParams.get('for') ?? undefined;
      const token = url.searchParams.get('token');
      if (!ok(board)) return null;
      return {
        source: { kind: 'greenhouse', board },
        externalId: token && /^\d+$/.test(token) ? token : null,
      };
    }
    const [board, jobs, id] = parts;
    if (!ok(board)) return null;
    return {
      source: { kind: 'greenhouse', board },
      externalId: jobs === 'jobs' && id && /^\d+$/.test(id) ? id : null,
    };
  }
  if (host === 'jobs.lever.co' || host === 'jobs.ashbyhq.com') {
    const [name, id] = parts;
    if (!ok(name)) return null;
    return {
      source:
        host === 'jobs.lever.co' ? { kind: 'lever', site: name } : { kind: 'ashby', board: name },
      externalId: ok(id) ? id : null,
    };
  }
  const workday = /^([a-z0-9_-]+)\.wd(\d{1,3})\.myworkdayjobs\.com$/.exec(host);
  if (workday) {
    const rest = /^[a-z]{2}-[A-Z]{2}$/.test(parts[0] ?? '') ? parts.slice(1) : parts;
    const [site] = rest;
    if (!ok(site) || !ok(workday[1])) return null;
    return {
      source: { kind: 'workday', tenant: workday[1], host: Number(workday[2]), site },
      // The same path the feed lists, which is how the feed names a job.
      externalId: rest[1] === 'job' ? `/${rest.slice(1).join('/')}` : null,
    };
  }
  if (/^[a-z0-9.-]+\.oraclecloud\.com$/.test(host)) {
    const site = parts[parts.indexOf('sites') + 1];
    const at = parts.indexOf('job');
    if (!parts.includes('sites') || !ok(site)) return null;
    const id = at >= 0 ? parts[at + 1] : undefined;
    return { source: { kind: 'oracle', host, site }, externalId: ok(id) ? id : null };
  }
  if (host === 'amazon.jobs' || host === 'www.amazon.jobs') {
    const at = parts.indexOf('jobs');
    const id = at >= 0 ? parts[at + 1] : undefined;
    return {
      source: { kind: 'site', site: 'amazon' },
      externalId: id && /^\d+$/.test(id) ? id : null,
    };
  }
  return null;
}
