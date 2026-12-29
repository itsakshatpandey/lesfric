import type { CreateNoteRequest, PatchNoteRequest, NoteDeleteStrategy } from '@lesfric/contracts';
import type { UnitOfWork, Tx } from '../../../shared/db/unit-of-work.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../shared/ids/id-generator.js';
import type { Clock } from '../../../shared/time/clock.js';
import { assetIds } from '../domain/blocks.js';
import { blocksToHtml, documentHtml } from '../domain/html.js';
import type { FileStore } from '../../../shared/files/file-store.js';
import { imageType } from '../../../shared/files/image-type.js';
import { canMove, descendantIds, subtree } from '../domain/tree.js';
import type { Note } from '../domain/types.js';
import type { PdfExporter } from '../ports/pdf-exporter.js';
import type { NoteRepository } from '../repositories/record.repository.js';

const VERSIONS_KEPT = 20;
/** Autosave writes every second or so. A version is kept at most this often. */
const VERSION_EVERY_MS = 5 * 60_000;

export class NotesService {
  constructor(
    private readonly notes: NoteRepository,
    private readonly files: FileStore,
    private readonly pdf: PdfExporter,
    private readonly uow: UnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  list(ctx: RequestContext) {
    return this.notes.listHeads(ctx.userId);
  }

  async get(ctx: RequestContext, id: string, tx?: Tx): Promise<Note> {
    const note = await this.notes.findById(ctx.userId, id, tx);
    if (!note) throw new NotFoundError('Note', id);
    return note;
  }

  async create(
    ctx: RequestContext,
    input: Required<CreateNoteRequest> & { blocks?: Note['blocks'] },
    tx?: Tx,
  ): Promise<Note> {
    if (input.parentNoteId) await this.get(ctx, input.parentNoteId, tx);
    const heads = await this.notes.listHeads(ctx.userId, tx);
    return this.notes.insert(
      {
        id: this.ids.next(),
        userId: ctx.userId,
        parentNoteId: input.parentNoteId,
        isFolder: input.isFolder,
        goalIds: [],
        revise: null,
        title: input.title,
        blocks: input.blocks ?? [],
        order: heads.reduce((max, n) => Math.max(max, n.order), 0) + 1,
        revision: 0,
      },
      tx,
    );
  }

  async patch(ctx: RequestContext, id: string, patch: PatchNoteRequest): Promise<Note> {
    return this.uow.run(async (tx) => {
      const note = await this.get(ctx, id, tx);
      if (patch.parentNoteId !== undefined && patch.parentNoteId !== note.parentNoteId) {
        const heads = await this.notes.listHeads(ctx.userId, tx);
        if (patch.parentNoteId) await this.get(ctx, patch.parentNoteId, tx);
        if (!canMove(heads, id, patch.parentNoteId)) {
          throw new ConflictError('LOOP', "A note can't be moved inside itself");
        }
        await this.notes.setParent(ctx.userId, [id], patch.parentNoteId, tx);
      }
      if (patch.goalIds) {
        await this.notes.setGoals(ctx.userId, id, [...new Set(patch.goalIds)], tx);
      }
      if (patch.revise !== undefined) {
        // The last switch wins for everything under it.
        const below = descendantIds(await this.notes.listHeads(ctx.userId, tx), id);
        await this.notes.setRevise(ctx.userId, [id], patch.revise, tx);
        await this.notes.setRevise(ctx.userId, below, null, tx);
      }
      if (patch.title === undefined && patch.blocks === undefined) return this.get(ctx, id, tx);
      if (patch.revision === undefined) throw new ValidationError('`revision` is required');
      if (patch.revision !== note.revision) throw changedElsewhere();
      await this.keepVersion(ctx, note, patch.keepVersion ?? false, tx);
      const saved = await this.notes.updateContent(
        ctx.userId,
        id,
        patch.revision,
        { title: patch.title, blocks: patch.blocks },
        tx,
      );
      if (!saved) throw changedElsewhere();
      return saved;
    });
  }

  /** Stores the note as it is now, unless that was done a moment ago and `always` is false. */
  async keepVersion(ctx: RequestContext, note: Note, always: boolean, tx: Tx) {
    if (note.blocks.length === 0) return;
    const [latest] = await this.notes.listVersions(ctx.userId, note.id, tx);
    const now = this.clock.now().getTime();
    if (!always && latest && now - latest.createdAt.getTime() < VERSION_EVERY_MS) return;
    await this.notes.addVersion(
      {
        id: this.ids.next(),
        userId: ctx.userId,
        noteId: note.id,
        revision: note.revision,
        title: note.title,
        blocks: note.blocks,
      },
      VERSIONS_KEPT,
      tx,
    );
  }

  async versions(ctx: RequestContext, id: string) {
    await this.get(ctx, id);
    return this.notes.listVersions(ctx.userId, id);
  }

  async delete(ctx: RequestContext, id: string, strategy: NoteDeleteStrategy): Promise<void> {
    const files = await this.uow.run(async (tx) => {
      const note = await this.get(ctx, id, tx);
      const heads = await this.notes.listHeads(ctx.userId, tx);
      let doomed = [id];
      if (strategy === 'cascade') {
        doomed = [id, ...descendantIds(heads, id)];
      } else {
        const children = heads.filter((n) => n.parentNoteId === id).map((n) => n.id);
        await this.notes.setParent(ctx.userId, children, note.parentNoteId, tx);
      }
      const assets = await this.notes.deleteNoteExtras(ctx.userId, doomed, tx);
      await this.notes.delete(ctx.userId, doomed, tx);
      return assets;
    });
    await this.files.remove(ctx.userId, files);
  }

  async addImage(ctx: RequestContext, noteId: string, bytes: Uint8Array) {
    await this.get(ctx, noteId);
    const mimeType = imageType(bytes);
    if (!mimeType) throw new ValidationError('Only PNG, JPEG, WebP and GIF images can be added');
    const asset = { id: this.ids.next(), userId: ctx.userId, noteId, mimeType, size: bytes.length };
    await this.files.write(ctx.userId, asset.id, bytes);
    await this.notes.insertAsset(asset);
    return asset;
  }

  async image(ctx: RequestContext, id: string) {
    const asset = await this.notes.findAsset(ctx.userId, id);
    if (!asset) throw new NotFoundError('Image', id);
    return { mimeType: asset.mimeType, bytes: await this.files.read(ctx.userId, id) };
  }

  async exportPdf(ctx: RequestContext, id: string, children: boolean) {
    const heads = await this.notes.listHeads(ctx.userId);
    const title = heads.find((n) => n.id === id)?.title;
    if (title === undefined) throw new NotFoundError('Note', id);
    const wanted = children ? subtree(heads, id).map((n) => n.note.id) : [id];
    const sections: { title: string; body: string }[] = [];
    for (const noteId of wanted) {
      const note = await this.get(ctx, noteId);
      const images = new Map<string, string>();
      for (const assetId of assetIds(note.blocks)) {
        const image = await this.image(ctx, assetId).catch(() => null);
        if (!image) continue;
        const data = Buffer.from(image.bytes).toString('base64');
        images.set(`record-asset:${assetId}`, `data:${image.mimeType};base64,${data}`);
      }
      const body = blocksToHtml(note.blocks, (url) => images.get(url) ?? null);
      sections.push({ title: note.title, body });
    }
    return { title: title || 'note', bytes: await this.pdf.fromHtml(documentHtml(sections)) };
  }
}

const changedElsewhere = () =>
  new ConflictError('STALE', 'This note changed somewhere else. Reload it to carry on.');
