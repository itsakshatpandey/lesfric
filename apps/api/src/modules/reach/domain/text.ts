const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  bull: '•',
  middot: '·',
  hellip: '…',
  trade: '™',
  reg: '®',
  copy: '©',
  euro: '€',
  pound: '£',
};

export const MAX_DESCRIPTION = 20_000;

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith('#')) {
      const code =
        name[1]?.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** Readable plain text from HTML. Some feeds encode their HTML, so decode before and after. */
export function htmlToText(html: string): string {
  const source = /<[a-z!/]/i.test(html) ? html : decodeEntities(html);
  const text = source
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<br\s*\/?>|<\/(p|li|h[1-6]|div|ul|ol|tr)\s*>/gi, '\n')
    .replace(/<[^<>]*>/g, ' ');
  return tidy(decodeEntities(text));
}

/** Collapses spaces and blank lines, and caps the length. */
export function tidy(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/•\n+/g, '• ')
    .trim()
    .slice(0, MAX_DESCRIPTION);
}

export function normaliseCompany(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(inc|ltd|llc|pvt|private|limited|technologies|technology)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

export function normaliseTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim();
}

export const jobKey = (company: string, title: string) =>
  `${normaliseCompany(company)}|${normaliseTitle(title)}`;

export const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
