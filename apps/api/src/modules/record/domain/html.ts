import type { Block } from './types.js';

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);

function inline(content: unknown): string {
  if (typeof content === 'string') return escape(content);
  if (Array.isArray(content)) return content.map(inline).join('');
  if (typeof content !== 'object' || content === null) return '';
  const item = content as {
    type?: string;
    text?: unknown;
    href?: unknown;
    content?: unknown;
    styles?: Record<string, unknown>;
  };
  if (item.type === 'link' && typeof item.href === 'string' && /^https?:/i.test(item.href)) {
    return `<a href="${escape(item.href)}">${inline(item.content)}</a>`;
  }
  if (typeof item.text !== 'string') return inline(item.content);
  let out = escape(item.text).replace(/\n/g, '<br>');
  const tags = { bold: 'strong', italic: 'em', code: 'code', underline: 'u', strike: 's' };
  for (const [style, tag] of Object.entries(tags)) {
    if (item.styles?.[style]) out = `<${tag}>${out}</${tag}>`;
  }
  return out;
}

function table(content: unknown): string {
  const rows = (content as { rows?: { cells: unknown[] }[] } | undefined)?.rows ?? [];
  const body = rows
    .map((r) => `<tr>${r.cells.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
    .join('');
  return `<table>${body}</table>`;
}

const listTags: Record<string, 'ul' | 'ol'> = {
  bulletListItem: 'ul',
  checkListItem: 'ul',
  toggleListItem: 'ul',
  numberedListItem: 'ol',
};

/** Blocks as HTML, with all text escaped. Toggles are printed open. */
export function blocksToHtml(
  blocks: readonly Block[],
  image: (url: string) => string | null,
): string {
  let html = '';
  let list: 'ul' | 'ol' | null = null;
  for (const block of blocks) {
    const tag = listTags[block.type] ?? null;
    if (tag !== list) {
      if (list) html += `</${list}>`;
      if (tag) html += `<${tag}>`;
      list = tag;
    }
    const children = blocksToHtml(block.children ?? [], image);
    const nested = children ? `<div class="nested">${children}</div>` : '';
    const text = block.type === 'table' ? '' : inline(block.content);
    if (tag) {
      const box = block.type === 'checkListItem' ? (block.props?.['checked'] ? '☑ ' : '☐ ') : '';
      html += `<li class="${block.type}">${box}${text}${nested}</li>`;
      continue;
    }
    if (block.type === 'heading') {
      const level = Math.min(Math.max(Number(block.props?.['level']) || 1, 1), 3) + 1;
      html += `<h${String(level)}>${text}</h${String(level)}>`;
    } else if (block.type === 'codeBlock') {
      html += `<pre>${text}</pre>`;
    } else if (block.type === 'quote') {
      html += `<blockquote>${text}</blockquote>`;
    } else if (block.type === 'table') {
      html += table(block.content);
    } else if (block.type === 'divider') {
      html += '<hr>';
    } else if (block.type === 'image') {
      const { url, caption: text_ } = block.props ?? {};
      const source = image(typeof url === 'string' ? url : '');
      const caption = typeof text_ === 'string' ? text_ : '';
      if (source) {
        html += `<figure><img src="${source}"><figcaption>${escape(caption)}</figcaption></figure>`;
      }
    } else {
      html += `<p>${text}</p>`;
    }
    html += nested;
  }
  return list ? `${html}</${list}>` : html;
}

export function documentHtml(notes: readonly { title: string; body: string }[]): string {
  const style = `body{font:11pt/1.5 system-ui,sans-serif;color:#101216;margin:0}
h1{font-size:20pt;border-bottom:2px solid #101216;padding-bottom:4pt}
h2,h3,h4{break-after:avoid;margin:14pt 0 4pt}
section+section{break-before:page}
pre,code{font-family:ui-monospace,monospace;background:#f1f2f4}
pre{white-space:pre-wrap;padding:8pt;border-radius:6pt;break-inside:avoid}
blockquote{margin:8pt 0;padding:4pt 12pt;border-left:3px solid #101216;background:#f6f7f8}
table{border-collapse:collapse;width:100%}td{border:1px solid #c8ccd2;padding:4pt 8pt}
img{max-width:100%;max-height:220mm}figure{margin:8pt 0;break-inside:avoid}
.nested{margin-left:14pt}.toggleListItem{font-weight:600}.toggleListItem .nested{font-weight:400}`;
  const sections = notes
    .map((n) => `<section><h1>${escape(n.title || 'Untitled')}</h1>${n.body}</section>`)
    .join('');
  return `<!doctype html><meta charset="utf-8"><style>${style}</style>${sections}`;
}
