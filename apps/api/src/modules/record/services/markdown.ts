import { marked, type Token, type Tokens } from 'marked';
import type { Block } from '../domain/types.js';

interface Text {
  type: 'text';
  text: string;
  styles: Record<string, true>;
}
type Inline = Text | { type: 'link'; href: string; content: Text[] };

const decode = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

function inline(tokens: readonly Token[] | undefined, styles: Record<string, true> = {}): Inline[] {
  return (tokens ?? []).flatMap((token): Inline[] => {
    const t = token as Tokens.Generic;
    if (t.type === 'strong') return inline(t.tokens, { ...styles, bold: true });
    if (t.type === 'em') return inline(t.tokens, { ...styles, italic: true });
    if (t.type === 'del') return inline(t.tokens, { ...styles, strike: true });
    if (t.type === 'codespan') {
      return [
        { type: 'text', text: decode(t['text'] as string), styles: { ...styles, code: true } },
      ];
    }
    if (t.type === 'br') return [{ type: 'text', text: '\n', styles }];
    if (t.type === 'link') {
      const href = t['href'] as string;
      const content = inline(t.tokens, styles).filter((c): c is Text => c.type === 'text');
      return /^https?:/i.test(href) ? [{ type: 'link', href, content }] : content;
    }
    if (t.type === 'image') return [];
    if (t.tokens) return inline(t.tokens, styles);
    const text = decode((t['text'] as string | undefined) ?? t.raw);
    return text ? [{ type: 'text', text, styles }] : [];
  });
}

const inlineOf = (markdown: string): Inline[] => inline(marked.Lexer.lexInline(markdown));

const callouts: Record<string, string> = {
  watch: 'Watch out: ',
  check: 'Check this: ',
  beyond: 'Beyond the chat: ',
};

/** Markdown from a reply, as the editor's blocks. */
export function markdownToBlocks(markdown: string, nextId: () => string): Block[] {
  const block = (
    type: string,
    content: unknown,
    props: Record<string, unknown> = {},
    children: Block[] = [],
  ): Block => ({ id: nextId(), type, props, content, children });

  function quote(token: Tokens.Blockquote): Block[] {
    // Several callouts may share one quote when no blank line separates them.
    const parts = token.text.split(/^(?=\[!\w+\])/m).filter((p) => p.trim());
    return parts.flatMap((part) => {
      const found = /^\[!(\w+)\][ \t]*(.*)\n?([\s\S]*)$/.exec(part);
      if (!found) return [block('quote', inlineOf(part.trim()))];
      const [, kind = '', first = '', rest = ''] = found;
      if (kind.toLowerCase() === 'question') {
        return [block('toggleListItem', inlineOf(first), {}, convert(marked.lexer(rest)))];
      }
      const label = callouts[kind.toLowerCase()] ?? '';
      const text = `${first} ${rest}`.replace(/\s+/g, ' ').trim();
      return [
        block('quote', [{ type: 'text', text: label, styles: { bold: true } }, ...inlineOf(text)]),
      ];
    });
  }

  function list(token: Tokens.List): Block[] {
    return token.items.map((item) => {
      const own = item.tokens.filter((t) => t.type === 'text' || t.type === 'paragraph');
      const rest = item.tokens.filter((t) => !own.includes(t));
      const type = item.task
        ? 'checkListItem'
        : token.ordered
          ? 'numberedListItem'
          : 'bulletListItem';
      const content = own.flatMap((t) => inline((t as Tokens.Generic).tokens));
      return block(
        type,
        content,
        item.task ? { checked: item.checked === true } : {},
        convert(rest),
      );
    });
  }

  function convert(tokens: readonly Token[]): Block[] {
    return tokens.flatMap((token): Block[] => {
      const t = token as Tokens.Generic;
      switch (t.type) {
        case 'space':
        case 'checkbox':
          return [];
        case 'heading':
          return [block('heading', inline(t.tokens), { level: Math.min(t['depth'] as number, 3) })];
        case 'code':
          return [
            block('codeBlock', [{ type: 'text', text: t['text'] as string, styles: {} }], {
              language: (t['lang'] as string | undefined) || 'text',
            }),
          ];
        case 'blockquote':
          return quote(token as Tokens.Blockquote);
        case 'list':
          return list(token as Tokens.List);
        case 'table': {
          const table = token as Tokens.Table;
          const rows = [table.header, ...table.rows].map((row) => ({
            cells: row.map((cell) => inline(cell.tokens)),
          }));
          return [block('table', { type: 'tableContent', rows })];
        }
        case 'hr':
          return [block('divider', undefined)];
        default:
          return [block('paragraph', t.tokens ? inline(t.tokens) : inlineOf(t.raw.trim()))];
      }
    });
  }

  return convert(marked.lexer(markdown));
}
