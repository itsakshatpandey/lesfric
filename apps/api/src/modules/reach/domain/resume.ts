import { found } from './skills.js';
import type { Ask, Profile, ResumeContent } from './types.js';

export const contentOf = (profile: Profile): ResumeContent => ({
  contact: profile.contact,
  education: profile.education,
  items: profile.items,
  skills: profile.skills,
});

/** What the resume says, as the skill expressions should read it. */
export function resumeText(content: Pick<ResumeContent, 'items' | 'skills'>): string {
  const items = content.items.flatMap((i) => [
    i.title,
    i.subtitle,
    i.stack,
    ...i.bullets.map((b) => b.text),
  ]);
  // The closing comma lets "C" and "Go" be found at the end of a list.
  const lists = content.skills.map((g) => `${g.items.join(', ')},`);
  return [...items.map((t) => (t ? `${t},` : '')), ...lists].join('\n');
}

/** Required skills of the job that this version doesn't show. */
export function notShown(
  asks: Ask[] | null,
  content: ResumeContent,
  custom: readonly string[],
): string[] {
  const shown = new Set(found(resumeText(content), custom));
  return (asks ?? [])
    .filter((a) => a.need === 'must' && !a.any.some((s) => shown.has(s)))
    .map((a) => a.any.join(' or '));
}
