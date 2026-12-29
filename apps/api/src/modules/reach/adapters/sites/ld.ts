import { arr, obj, type Raw } from '../parse.js';

/** The schema.org job posting a page carries for search engines. */
export function jobPosting(html: string): Raw | null {
  for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const value = JSON.parse(m[1] ?? '') as unknown;
      const found = [value, ...arr(value), ...arr(obj(value)['@graph'])]
        .map(obj)
        .find((v) => v['@type'] === 'JobPosting');
      if (found) return found;
    } catch {
      // Another block may still be readable.
    }
  }
  return null;
}
