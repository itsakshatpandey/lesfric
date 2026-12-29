import { flatten, blockText } from './blocks.js';
import type { Block, CardDraft, CardType } from './types.js';

const TYPES: readonly CardType[] = [
  'recall',
  'why',
  'scenario',
  'compare',
  'cloze',
  'mcq',
  'order',
];

/** Reads the questions of an `@@ cards:` section. One that can't be asked is left out. */
export function parseCards(text: string): CardDraft[] {
  const blocks: { type: string; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const found = /^\?\s*([a-z]+)\s*$/i.exec(line.trim());
    if (found) blocks.push({ type: (found[1] ?? '').toLowerCase(), lines: [] });
    else blocks.at(-1)?.lines.push(line);
  }
  return blocks.flatMap(({ type, lines }) => {
    const card = readCard(TYPES.find((t) => t === type) ?? 'recall', lines);
    return card ? [card] : [];
  });
}

function readCard(type: CardType, lines: readonly string[]): CardDraft | null {
  const question: string[] = [];
  const answer: string[] = [];
  const right: string[] = [];
  const wrong: string[] = [];
  const steps: string[] = [];
  let section: string | null = null;
  let part: string[] = question;
  for (const line of lines) {
    const tagged = /^\s*(S|Q|A):\s?(.*)$/.exec(line);
    if (tagged) {
      const [, tag, rest = ''] = tagged;
      if (tag === 'S') section = rest.replace(/^#+\s*/, '').trim() || null;
      else {
        part = tag === 'Q' ? question : answer;
        part.push(rest);
      }
      continue;
    }
    const choice = type === 'mcq' ? /^\s*([+-])\s+(.*)$/.exec(line) : null;
    const step = type === 'order' ? /^\s*\d+[.)]\s+(.*)$/.exec(line) : null;
    if (choice) (choice[1] === '+' ? right : wrong).push((choice[2] ?? '').trim());
    else if (step) steps.push((step[1] ?? '').trim());
    else part.push(line);
  }
  const q = question.join('\n').trim().slice(0, 2000);
  const a = answer.join('\n').trim().slice(0, 4000);
  if (!q) return null;
  const card = { type, question: q, answer: a, options: [] as string[], section };
  if (type === 'mcq') {
    // The first option is the right one. Screens shuffle them.
    if (right.length !== 1 || wrong.length === 0) return null;
    return { ...card, options: [...right, ...wrong].slice(0, 6) };
  }
  if (type === 'order') return steps.length > 1 ? { ...card, options: steps.slice(0, 10) } : null;
  return a ? card : null;
}

interface Switchable {
  id: string;
  parentNoteId: string | null;
  revise: boolean | null;
}

/** The notes being revised: each follows the nearest switch at or above it, and is on by default. */
export function revisedIds(notes: readonly Switchable[]): Set<string> {
  const byId = new Map(notes.map((n) => [n.id, n]));
  const on = new Set<string>();
  for (const note of notes) {
    let at: Switchable | undefined = note;
    while (at && at.revise === null) {
      at = at.parentNoteId ? byId.get(at.parentNoteId) : undefined;
    }
    if (at?.revise ?? true) on.add(note.id);
  }
  return on;
}

/** Takes one card from each note in turn, so a session never stays on one topic. */
export function interleave<T extends { noteId: string }>(cards: readonly T[]): T[] {
  const queues = new Map<string, T[]>();
  for (const card of cards) queues.set(card.noteId, [...(queues.get(card.noteId) ?? []), card]);
  const out: T[] = [];
  for (let round = 0; out.length < cards.length; round += 1) {
    for (const queue of queues.values()) {
      const card = queue[round];
      if (card) out.push(card);
    }
  }
  return out;
}

/** The block of the heading a question says it is about. */
export function headingId(blocks: readonly Block[], section: string | null): string | null {
  if (!section) return null;
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const found = flatten(blocks).find(
    ({ block }) => block.type === 'heading' && plain(blockText(block)) === plain(section),
  );
  return found?.block.id ?? null;
}

const WORTH_REREADING = /recap|summary|key (terms|points|ideas|takeaways)|takeaways/i;

/** The parts of a note worth a quick reread: its recaps, key terms and warnings. */
export function revisionBlocks(blocks: readonly Block[]): Block[] {
  const out: Block[] = [];
  let within: number | null = null;
  for (const block of blocks) {
    const level = block.type === 'heading' ? Number(block.props?.['level'] ?? 1) : null;
    if (level !== null && within !== null && level <= within) within = null;
    if (level !== null && within === null && WORTH_REREADING.test(blockText(block))) within = level;
    if (within !== null || (block.type === 'quote' && /^watch out/i.test(blockText(block)))) {
      out.push(block);
    }
  }
  // A note without any of those is short enough, or odd enough, to be shown whole.
  return out.length > 0 ? out : [...blocks];
}
