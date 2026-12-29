import type { ApplyJobRequest, CreateJobRequest } from '@lesfric/contracts';
import type { Tx, UnitOfWork } from '../../../shared/db/unit-of-work.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import { addToSection, flatten, replaceText } from '../domain/blocks.js';
import { buildCardsPrompt, buildPrompt, END_MARKER } from '../domain/prompt.js';
import { parseReply } from '../domain/reply.js';
import { subtree } from '../domain/tree.js';
import type { Change, Job, Note } from '../domain/types.js';
import type { JobRepository, NoteRepository } from '../repositories/record.repository.js';
import type { CardsService } from './cards.service.js';
import { markdownToBlocks } from './markdown.js';
import type { NotesService } from './notes.service.js';

/** A job is one round trip through the chat: a prompt out, a reply back, then a review. */
export class JobsService {
  constructor(
    private readonly jobs: JobRepository,
    private readonly notes: NoteRepository,
    private readonly notesService: NotesService,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly cards: CardsService,
  ) {}

  async get(ctx: RequestContext, id: string): Promise<Job> {
    const job = await this.jobs.findById(ctx.userId, id);
    if (!job) throw new NotFoundError('Job', id);
    return job;
  }

  list(ctx: RequestContext) {
    return this.jobs.listOpen(ctx.userId);
  }

  async create(ctx: RequestContext, input: Required<CreateJobRequest>): Promise<Job> {
    const target = input.targetNoteId ? await this.notesService.get(ctx, input.targetNoteId) : null;
    const heads = await this.notes.listHeads(ctx.userId);
    const ordered = heads
      .filter((n) => n.parentNoteId === null)
      .flatMap((root) => subtree(heads, root.id));
    if (input.cardsOnly && !target) throw new ValidationError('Pick the note to ask about');
    const prompt =
      input.cardsOnly && target
        ? buildCardsPrompt(target.title || 'Untitled', target.blocks)
        : buildPrompt({
            conversation: input.conversation,
            startFrom: input.startFrom,
            instruction: input.instruction,
            tree: ordered.map(({ note, depth }) => ({ title: note.title || 'Untitled', depth })),
            target,
          });
    const verb = input.cardsOnly ? 'Questions on' : 'Adding to';
    return this.jobs.insert({
      id: this.ids.next(),
      userId: ctx.userId,
      title: target ? `${verb} ${target.title || 'Untitled'}` : 'New notes',
      targetNoteId: input.targetNoteId,
      prompt,
      noteIds: ordered.map((n) => n.note.id),
      blockIds: flatten(target?.blocks ?? []).map((b) => b.block.id),
      status: 'awaiting_reply',
      changes: [],
    });
  }

  /** Reads a pasted reply. A reply that can't be used is refused, so you can paste again. */
  async reply(ctx: RequestContext, id: string, reply: string): Promise<Job> {
    const job = await this.get(ctx, id);
    if (job.status === 'applied') throw new ConflictError('APPLIED', 'Those notes are already in');
    if (!reply.includes(END_MARKER)) {
      throw new ValidationError(
        `The reply looks cut off: it doesn't end with ${END_MARKER}. If ChatGPT stopped early, send it "continue" and paste that part under the first.`,
      );
    }
    const target = job.targetNoteId ? await this.notesService.get(ctx, job.targetNoteId) : null;
    const changes = parseReply(reply, {
      noteIds: job.noteIds,
      blockIds: job.blockIds,
      target,
      toBlocks: (markdown) => markdownToBlocks(markdown, () => this.ids.next()),
      nextId: () => this.ids.next(),
    });
    if (changes.length === 0) {
      throw new ValidationError(
        'No notes were found in that. Use the Copy button under the reply, and paste all of it.',
      );
    }
    const first = changes.find((c) => c.type === 'new');
    const title = target || !first ? job.title : first.title;
    await this.jobs.update(ctx.userId, id, { status: 'review', title, changes });
    return this.get(ctx, id);
  }

  async discard(ctx: RequestContext, id: string) {
    await this.get(ctx, id);
    await this.jobs.delete(ctx.userId, id);
  }

  /** Puts the accepted changes into the tree. Nothing you wrote is replaced unless accepted. */
  async apply(ctx: RequestContext, id: string, input: ApplyJobRequest) {
    const job = await this.get(ctx, id);
    if (job.status !== 'review') throw new ConflictError('NOT_IN_REVIEW', 'Nothing to apply');
    const accepted = new Map(input.accept.map((a) => [a.changeId, a]));

    return this.uow.run(async (tx) => {
      const created = new Map<string, string>();
      const noteIds = new Set<string>();
      let skipped = 0;
      // A parent comes before its children in the reply, so one pass is enough.
      for (const change of job.changes) {
        const choice = accepted.get(change.id);
        if (!choice || change.type !== 'new') continue;
        const wanted =
          choice.parentNoteId !== undefined
            ? choice.parentNoteId
            : change.parentChangeId
              ? (created.get(change.parentChangeId) ?? null)
              : change.parentNoteId;
        const parent = wanted ? await this.notes.findById(ctx.userId, wanted, tx) : null;
        const note = await this.notesService.create(
          ctx,
          {
            title: choice.title || change.title,
            parentNoteId: parent?.id ?? null,
            isFolder: false,
            blocks: change.blocks,
          },
          tx,
        );
        await this.cards.add(ctx, note, kept(change, choice.cards), tx);
        created.set(change.id, note.id);
        noteIds.add(note.id);
      }

      const edits = job.changes.filter(
        (c) => (c.type === 'add' || c.type === 'correct') && accepted.has(c.id),
      );
      if (edits.length > 0 && job.targetNoteId) {
        const note = await this.notesService.get(ctx, job.targetNoteId, tx);
        const result = applyEdits(note, edits);
        skipped = result.skipped;
        if (result.skipped < edits.length) {
          await this.save(ctx, note, result.blocks, tx);
          noteIds.add(note.id);
        }
      }

      const asked = job.changes.filter((c) => c.type === 'cards' && accepted.has(c.id));
      if (asked.length > 0 && job.targetNoteId) {
        // Read after the edits, so a question can point at a heading they added.
        const note = await this.notesService.get(ctx, job.targetNoteId, tx);
        const drafts = asked.flatMap((c) => kept(c, accepted.get(c.id)?.cards));
        await this.cards.add(ctx, note, drafts, tx);
        noteIds.add(note.id);
      }

      await this.jobs.update(ctx.userId, id, { status: 'applied' }, tx);
      return { noteIds: [...noteIds], skipped };
    });
  }

  private async save(ctx: RequestContext, note: Note, blocks: Note['blocks'], tx: Tx) {
    await this.notesService.keepVersion(ctx, note, true, tx);
    const saved = await this.notes.updateContent(
      ctx.userId,
      note.id,
      note.revision,
      { blocks },
      tx,
    );
    if (!saved) throw new ConflictError('STALE', 'The note changed while applying. Try again.');
  }
}

/** The questions of a change that were left ticked. With no list given, all of them. */
function kept(change: Change, indexes: readonly number[] | undefined) {
  const cards = (change as Partial<Change>).cards ?? [];
  return indexes ? cards.filter((_, i) => indexes.includes(i)) : cards;
}

function applyEdits(note: Note, edits: readonly Change[]) {
  let blocks = note.blocks;
  let skipped = 0;
  for (const edit of edits) {
    if (edit.type === 'add') {
      blocks = addToSection(blocks, edit.blockId, edit.blocks);
      continue;
    }
    const next = replaceText(
      blocks,
      edit.blockId ?? '',
      edit.oldText ?? '',
      edit.blocks[0]?.content,
    );
    if (next) blocks = next;
    else skipped += 1;
  }
  return { blocks, skipped };
}
