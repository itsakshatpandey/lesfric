import type { Rule } from './types.js';

type Seed = Omit<Rule, 'id'>;

/** First rules, made from the user's own category names. Editable like any other. */
export function defaultRules(categories: readonly { id: string; name: string }[]): Seed[] {
  const find = (name: string) =>
    categories.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id ?? null;
  const social = find('Social Media');
  const talking = find('Talking/Hanging out');
  const rule = (
    by: Rule['match']['by'],
    value: string,
    categoryId: string,
    label: string,
  ): Seed => ({
    match: { by, value },
    kind: 'activity',
    label,
    categoryId,
    taskId: null,
    minMinutes: null,
    shortCategoryId: null,
    auto: false,
  });
  const out: Seed[] = [];
  if (social) {
    for (const [app, site, label] of [
      ['com.instagram.android', 'instagram.com', 'Insta'],
      ['com.reddit.frontpage', 'reddit.com', 'Reddit'],
      ['com.linkedin.android', 'linkedin.com', 'LinkedIn'],
      ['com.google.android.youtube', 'youtube.com', 'YouTube'],
    ] as const) {
      out.push(rule('app', app, social, label), rule('site', site, social, label));
    }
  }
  if (talking) {
    out.push(rule('app', 'call', talking, 'Call'));
    out.push({
      ...rule('app', 'com.whatsapp', talking, 'WhatsApp'),
      minMinutes: 5,
      shortCategoryId: social,
    });
  }
  return out;
}
