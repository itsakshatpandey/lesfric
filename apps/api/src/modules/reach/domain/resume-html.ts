import type { Item, ResumeContent } from './types.js';

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

const row = (left: string, right: string) =>
  left || right ? `<div class="row"><span>${left}</span><span>${right}</span></div>` : '';

function itemHtml(item: Item): string {
  const head = `<b>${escape(item.title)}</b>${item.organisation ? `, ${escape(item.organisation)}` : ''}${item.stack ? ` <i>| ${escape(item.stack)}</i>` : ''}`;
  const bullets = item.bullets.map((b) => `<li>${escape(b.text)}</li>`).join('');
  return `<div class="item">${row(head, escape(item.dates))}${item.subtitle ? `<div><i>${escape(item.subtitle)}</i></div>` : ''}${bullets ? `<ul>${bullets}</ul>` : ''}</div>`;
}

const section = (title: string, body: string) => (body ? `<h2>${title}</h2>${body}` : '');

/** One self-contained page: single column, no tables or images, so applicant systems can read it. */
export function resumeHtml(content: ResumeContent, compact: boolean): string {
  const { contact, education, items, skills } = content;
  const name = `${contact.firstName} ${contact.lastName}`.trim();
  const link = (href: string, text: string) => `<a href="${escape(href)}">${escape(text)}</a>`;
  const line = [
    contact.phone && escape(contact.phone),
    contact.email && link(`mailto:${contact.email}`, contact.email),
    ...contact.links.map((l) => link(l.url, l.url.replace(/^https:\/\/(www\.)?|\/$/g, ''))),
    contact.city && escape(contact.city),
  ]
    .filter(Boolean)
    .join(' | ');
  const schools = education
    .map(
      (e) =>
        `<div class="item">${row(`<b>${escape(e.school)}</b>`, escape(e.dates))}${row(`<i>${escape(e.degree)}</i>`, escape(e.detail))}</div>`,
    )
    .join('');
  const of = (kinds: Item['kind'][]) =>
    items
      .filter((i) => kinds.includes(i.kind))
      .map(itemHtml)
      .join('');
  const lists = skills
    .filter((g) => g.items.length)
    .map((g) => `<div><b>${escape(g.group)}:</b> ${escape(g.items.join(', '))}</div>`)
    .join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(name)}</title><style>
@page{size:A4;margin:12mm 14mm}
body{font:${compact ? '9.8' : '10.5'}pt/${compact ? '1.22' : '1.3'} "Liberation Serif","Times New Roman",serif;color:#000;background:#fff;margin:0}
h1{font-size:2em;text-align:center;margin:0}
p{text-align:center;margin:2px 0 0}
h2{font-size:1.1em;text-transform:uppercase;border-bottom:1px solid #000;margin:${compact ? '6px 0 3px' : '9px 0 4px'}}
a{color:#000;text-decoration:none}
.row{display:flex;justify-content:space-between;gap:12px}
.row span:last-child{text-align:right;flex-shrink:0}
.item{margin-bottom:${compact ? '2px' : '4px'}}
ul{margin:2px 0 0;padding-left:16px}
</style></head><body><h1>${escape(name)}</h1><p>${line}</p>
${section('Education', schools)}
${section('Experience', of(['experience', 'other']))}
${section('Skills', lists)}
${section('Projects', of(['project']))}
</body></html>`;
}

/** The next thing to give up to get onto one page. Null when nothing more can go. */
export function shorten(content: ResumeContent, attempt: number): ResumeContent | null {
  const items = content.items.map((i) => ({ ...i, bullets: [...i.bullets] }));
  const projects = items.filter((i) => i.kind === 'project');
  const last = projects.at(-1);
  // One line first, then whole projects from the end.
  if (last && attempt === 0 && last.bullets.length > 1) last.bullets.pop();
  else if (last) items.splice(items.indexOf(last), 1);
  else {
    const long = items.findLast((i) => i.bullets.length > 2);
    if (!long) return null;
    long.bullets.pop();
  }
  return { ...content, items };
}
