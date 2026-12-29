import { blockText, flatten } from './blocks.js';
import { parseCards } from './cards.js';
import { END_MARKER } from './prompt.js';
import type { Block, Change } from './types.js';

export interface ReplyContext {
  /** Note ids in the order the prompt numbered them (N1, N2, …). */
  noteIds: readonly string[];
  target: { id: string; title: string; blocks: readonly Block[] } | null;
  /** Block ids in the order the prompt numbered them (B1, B2, …). */
  blockIds: readonly string[];
  toBlocks: (markdown: string) => Block[];
  nextId: () => string;
}

interface Section {
  command: string;
  argument: string;
  body: string[];
}

/**
 * The notes inside a reply. Code fences around it are dropped, including those left in the
 * middle when a continued reply is pasted under the first part.
 */
export function unwrapReply(reply: string): string {
  const lines = reply
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*~~~~\w*\s*$/.test(l));
  const start = lines.findIndex((l) => l.startsWith('@@ '));
  if (start === -1) return '';
  return lines
    .slice(start)
    .filter((l) => l.trim() !== END_MARKER)
    .join('\n');
}

function sections(text: string): Section[] {
  const out: Section[] = [];
  for (const line of text.split('\n')) {
    const found = /^@@ (new|child|parent|add|correct|cards):\s*(.*)$/.exec(line);
    if (found) out.push({ command: found[1] ?? '', argument: (found[2] ?? '').trim(), body: [] });
    else out.at(-1)?.body.push(line);
  }
  return out;
}

const numberAfter = (letter: string, text: string): number | null => {
  const found = new RegExp(`${letter}(\\d+)`, 'i').exec(text);
  return found ? Number(found[1]) - 1 : null;
};

/** Turns a reply in the asked-for layout into proposed changes. Unknown parts are ignored. */
export function parseReply(reply: string, ctx: ReplyContext): Change[] {
  const changes: Change[] = [];
  const targetBlocks = ctx.target ? flatten(ctx.target.blocks) : [];
  let lastNew: Change | null = null;
  let root: Change | null = null;

  const change = (type: Change['type'], title: string, blocks: Block[]): Change => ({
    id: ctx.nextId(),
    type,
    title,
    noteId: null,
    parentNoteId: null,
    parentChangeId: null,
    blockId: null,
    sectionTitle: null,
    oldText: null,
    blocks,
    cards: [],
  });

  for (const section of sections(unwrapReply(reply))) {
    const body = section.body.join('\n').trim();
    if (section.command === 'cards') {
      const cards = parseCards(body);
      if (cards.length === 0) continue;
      if (ctx.target) {
        const next = change('cards', ctx.target.title, []);
        next.noteId = ctx.target.id;
        next.cards = cards;
        changes.push(next);
      } else {
        lastNew?.cards.push(...cards);
      }
    } else if (section.command === 'parent') {
      // The new note's own text follows its parent line.
      if (!lastNew || ctx.target) continue;
      const index = numberAfter('N', section.argument);
      lastNew.parentNoteId = index === null ? null : (ctx.noteIds[index] ?? null);
      lastNew.blocks.push(...ctx.toBlocks(body));
    } else if (section.command === 'new' || section.command === 'child') {
      const next = change('new', section.argument.slice(0, 200) || 'Untitled', ctx.toBlocks(body));
      if (section.command === 'child') {
        if (ctx.target) next.parentNoteId = ctx.target.id;
        else next.parentChangeId = root?.id ?? null;
      } else {
        root = next;
      }
      lastNew = next;
      changes.push(next);
    } else if (ctx.target) {
      const blocks = ctx.toBlocks(body);
      if (blocks.length === 0) continue;
      const index = numberAfter('B', section.argument);
      const id = index === null ? undefined : ctx.blockIds[index];
      const ref = targetBlocks.find((b) => b.block.id === id)?.block;
      if (section.command === 'add') {
        const next = change('add', ctx.target.title, blocks);
        next.noteId = ctx.target.id;
        const heading = ref?.type === 'heading' ? ref : undefined;
        next.blockId = heading?.id ?? null;
        next.sectionTitle = heading ? blockText(heading) : null;
        changes.push(next);
      } else if (ref) {
        const next = change('correct', ctx.target.title, blocks.slice(0, 1));
        next.noteId = ctx.target.id;
        next.blockId = ref.id;
        next.oldText = blockText(ref);
        changes.push(next);
      }
    }
  }
  return changes.filter((c) => c.blocks.length > 0 || c.type === 'new' || c.type === 'cards');
}
