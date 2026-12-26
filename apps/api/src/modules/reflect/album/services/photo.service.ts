import { NotFoundError, ValidationError } from '../../../../shared/errors/app-error.js';
import type { FileStore } from '../../../../shared/files/file-store.js';
import { imageType } from '../../../../shared/files/image-type.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import { todayIn } from '../../../../shared/time/dates.js';
import type { Photo, PhotoTarget } from '../domain/types.js';
import type { PhotoRepository } from '../repositories/photo.repository.js';

export type Targets = Record<
  Exclude<Photo['kind'], 'day'>,
  (ctx: RequestContext, id: string) => Promise<boolean>
>;

/** The things dated on one of the user's local days that take their pictures' date from there. */
export type OnDay = (ctx: RequestContext, date: string) => Promise<PhotoTarget[]>;

/** The interactions a person is in: standalone ones, and time entries with them on. */
export type OfPerson = (ctx: RequestContext, personId: string) => Promise<PhotoTarget[]>;

export class PhotoService {
  constructor(
    private readonly photos: PhotoRepository,
    private readonly files: FileStore,
    private readonly targets: Targets,
    private readonly onDay: OnDay,
    private readonly ofPerson: OfPerson,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** A person's pictures include those of every interaction with them. */
  async list(ctx: RequestContext, target: PhotoTarget) {
    if (target.kind !== 'person') return this.photos.list(ctx.userId, target);
    const interactions = await this.ofPerson(ctx, target.targetId);
    return this.photos.listFor(ctx.userId, [target, ...interactions]);
  }

  /** Every picture of a day, wherever it was added from. */
  async day(ctx: RequestContext, date: string) {
    const targets = [{ kind: 'day' as const, targetId: date }, ...(await this.onDay(ctx, date))];
    return this.photos.listOnDay(ctx.userId, date, targets);
  }

  async add(
    ctx: RequestContext,
    { kind, targetId }: PhotoTarget,
    date: string | undefined,
    bytes: Uint8Array,
  ) {
    if (kind !== 'day' && !(await this.targets[kind](ctx, targetId))) {
      throw new NotFoundError(kind, targetId);
    }
    const mimeType = imageType(bytes);
    if (!mimeType) throw new ValidationError('Only PNG, JPEG, WebP and GIF pictures can be added');
    const id = this.ids.next();
    await this.files.write(ctx.userId, id, bytes);
    return this.photos.insert({
      id,
      userId: ctx.userId,
      kind,
      targetId,
      // Only these two have no date of their own.
      date:
        kind === 'person' || kind === 'goal' ? (date ?? todayIn(ctx.timezone, this.clock)) : null,
      mimeType,
      size: bytes.length,
    });
  }

  async file(ctx: RequestContext, id: string) {
    const photo = await this.photos.findById(ctx.userId, id);
    if (!photo) return null;
    return { mimeType: photo.mimeType, bytes: await this.files.read(ctx.userId, id) };
  }

  async delete(ctx: RequestContext, id: string) {
    if (!(await this.photos.findById(ctx.userId, id))) throw new NotFoundError('Picture', id);
    await this.remove(ctx, [id]);
  }

  async prune(ctx: RequestContext) {
    for (const target of await this.photos.targets(ctx.userId)) {
      if (target.kind === 'day' || (await this.targets[target.kind](ctx, target.targetId)))
        continue;
      const gone = await this.photos.list(ctx.userId, target);
      await this.remove(
        ctx,
        gone.map((p) => p.id),
      );
    }
  }

  private async remove(ctx: RequestContext, ids: readonly string[]) {
    await this.photos.delete(ctx.userId, ids);
    await this.files.remove(ctx.userId, ids);
  }
}
