import type {
  PatchCardRequest,
  Rating,
  RevisionPage,
  CardSessionResponse,
} from '@lesfric/contracts';
import { createEmptyCard, fsrs, Rating as Grade, State } from 'ts-fsrs';
import type { Tx } from '../../../shared/db/unit-of-work.js';
import { NotFoundError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { toDateStringInZone } from '../../../shared/time/dates.js';
import { headingId, interleave, revisedIds, revisionBlocks } from '../domain/cards.js';
import { subtree } from '../domain/tree.js';
import type { Card, CardDraft, Note } from '../domain/types.js';
import type { CardRepository, NoteRepository } from '../repositories/record.repository.js';

const PER_SESSION = 10;
const NEW_PER_DAY = 10;

// Days, not minutes: a forgotten card is repeated inside the session by the screen itself.
const scheduler = fsrs({ enable_short_term: false, enable_fuzz: false });
const GRADES = { again: Grade.Again, hard: Grade.Hard, good: Grade.Good } as const;
const STATES = [State.New, State.Learning, State.Review, State.Relearning];

export class CardsService {
  constructor(
    private readonly cards: CardRepository,
    private readonly notes: NoteRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async add(ctx: RequestContext, note: Note, drafts: readonly CardDraft[], tx?: Tx) {
    const now = this.clock.now();
    await this.cards.insert(
      drafts.map((draft) => ({
        ...draft,
        id: this.ids.next(),
        userId: ctx.userId,
        noteId: note.id,
        blockId: headingId(note.blocks, draft.section),
        due: now,
        memory: null,
        introducedAt: null,
      })),
      tx,
    );
  }

  /** Due reviews first, then new questions up to the day's limit, mixed across notes. */
  async session(ctx: RequestContext): Promise<CardSessionResponse> {
    const now = this.clock.now();
    const today = toDateStringInZone(now, ctx.timezone);
    const heads = await this.notes.listHeads(ctx.userId);
    const on = revisedIds(heads);
    const all = await this.cards.list(ctx.userId);
    const eligible = all.filter((c) => on.has(c.noteId));
    const introduced = all.filter(
      (c) => c.introducedAt && toDateStringInZone(c.introducedAt, ctx.timezone) === today,
    ).length;
    // A review is due for the whole of its day, not from the hour it was last answered.
    const reviews = eligible.filter(
      (c) => c.memory && toDateStringInZone(c.due, ctx.timezone) <= today,
    );
    const fresh = interleave(eligible.filter((c) => !c.memory)).slice(
      0,
      Math.max(0, NEW_PER_DAY - introduced),
    );
    const due = [...reviews, ...fresh];
    const titles = new Map(heads.map((n) => [n.id, n.title || 'Untitled']));
    return {
      due: due.length,
      cards: interleave(due.slice(0, PER_SESSION)).map((c) => ({
        id: c.id,
        type: c.type,
        question: c.question,
        answer: c.answer,
        options: c.options,
        noteId: c.noteId,
        noteTitle: titles.get(c.noteId) ?? 'Untitled',
        blockId: c.blockId,
        days: {
          again: this.next(c, 'again', now).scheduled_days,
          hard: this.next(c, 'hard', now).scheduled_days,
          good: this.next(c, 'good', now).scheduled_days,
        },
      })),
    };
  }

  async review(ctx: RequestContext, id: string, rating: Rating) {
    const card = await this.get(ctx, id);
    const now = this.clock.now();
    const memory = this.next(card, rating, now);
    await this.cards.update(ctx.userId, id, {
      memory: { ...memory },
      due: memory.due,
      introducedAt: card.introducedAt ?? now,
    });
  }

  async edit(ctx: RequestContext, id: string, patch: PatchCardRequest) {
    await this.get(ctx, id);
    await this.cards.update(ctx.userId, id, {
      ...(patch.question !== undefined && { question: patch.question }),
      ...(patch.answer !== undefined && { answer: patch.answer }),
    });
  }

  async remove(ctx: RequestContext, id: string) {
    await this.get(ctx, id);
    await this.cards.delete(ctx.userId, id);
  }

  /** A note and what is under it, to read through. The notes forgotten most come first. */
  async revision(ctx: RequestContext, id: string): Promise<RevisionPage[]> {
    const heads = await this.notes.listHeads(ctx.userId);
    const wanted = subtree(heads, id).filter(({ note }) => !note.isFolder);
    if (!heads.some((n) => n.id === id)) throw new NotFoundError('Note', id);
    const lapses = new Map<string, number>();
    for (const c of await this.cards.list(ctx.userId)) {
      lapses.set(c.noteId, (lapses.get(c.noteId) ?? 0) + (c.memory?.lapses ?? 0));
    }
    wanted.sort((a, b) => (lapses.get(b.note.id) ?? 0) - (lapses.get(a.note.id) ?? 0));
    const pages: RevisionPage[] = [];
    for (const { note } of wanted) {
      const full = await this.notes.findById(ctx.userId, note.id);
      if (!full || full.blocks.length === 0) continue;
      pages.push({
        noteId: full.id,
        title: full.title || 'Untitled',
        blocks: revisionBlocks(full.blocks),
      });
    }
    return pages;
  }

  private async get(ctx: RequestContext, id: string): Promise<Card> {
    const card = await this.cards.findById(ctx.userId, id);
    if (!card) throw new NotFoundError('Card', id);
    return card;
  }

  private next(card: Card, rating: Rating, now: Date) {
    const before = card.memory
      ? {
          ...card.memory,
          state: STATES[card.memory.state] ?? State.New,
          elapsed_days: card.memory.elapsed_days ?? 0,
        }
      : createEmptyCard(now);
    return scheduler.next(before, now, GRADES[rating]).card;
  }
}
