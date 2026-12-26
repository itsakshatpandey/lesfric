import type { Block } from './types.js';

function inlineText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(inlineText).join('');
  if (typeof content !== 'object' || content === null) return '';
  const item = content as { text?: unknown; content?: unknown; rows?: { cells: unknown[] }[] };
  if (typeof item.text === 'string') return item.text;
  if (item.rows) return item.rows.map((r) => r.cells.map(inlineText).join(' | ')).join(' / ');
  return inlineText(item.content);
}

/** The words of one block, without its children. */
export function blockText(block: Block): string {
  return inlineText(block.content);
}

/** Every block with its depth, in reading order. */
export function flatten(blocks: readonly Block[], depth = 0): { block: Block; depth: number }[] {
  return blocks.flatMap((block) => [{ block, depth }, ...flatten(block.children ?? [], depth + 1)]);
}

function level(block: Block): number | null {
  if (block.type !== 'heading') return null;
  const value = block.props?.['level'];
  return typeof value === 'number' ? value : 1;
}

/**
 * Adds blocks at the end of the section that starts at a heading: before the next heading of
 * the same or a higher level. With no heading, or one that is gone, at the end of the note.
 */
export function addToSection(
  blocks: readonly Block[],
  headingId: string | null,
  added: readonly Block[],
): Block[] {
  let end = blocks.length;
  const start = blocks.findIndex((b) => b.id === headingId);
  const heading = start === -1 ? undefined : blocks[start];
  if (heading) {
    const own = level(heading) ?? 6;
    const next = blocks.findIndex((b, i) => i > start && (level(b) ?? Infinity) <= own);
    if (next !== -1) end = next;
  }
  // The editor keeps an empty line at the end of a note. New blocks go before it.
  while (end > 0 && isEmptyLine(blocks[end - 1])) end -= 1;
  return [...blocks.slice(0, end), ...added, ...blocks.slice(end)];
}

function isEmptyLine(block: Block | undefined): boolean {
  return block?.type === 'paragraph' && blockText(block) === '' && !block.children?.length;
}

/**
 * Swaps the words of one block, keeping its type and children. Null if the block is gone or
 * no longer says what it said when the correction was proposed.
 */
export function replaceText(
  blocks: readonly Block[],
  blockId: string,
  oldText: string,
  content: unknown,
): Block[] | null {
  const found = new Set<string>();
  const walk = (list: readonly Block[]): Block[] =>
    list.map((block) => {
      if (block.id === blockId && blockText(block) === oldText) {
        found.add(block.id);
        return { ...block, content };
      }
      return block.children ? { ...block, children: walk(block.children) } : block;
    });
  const result = walk(blocks);
  return found.size > 0 ? result : null;
}

export function assetIds(blocks: readonly Block[]): string[] {
  return flatten(blocks).flatMap(({ block }) => {
    const url = block.props?.['url'];
    return typeof url === 'string' && url.startsWith('record-asset:') ? [url.slice(13)] : [];
  });
}
