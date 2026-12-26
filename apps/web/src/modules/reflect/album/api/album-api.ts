import type { PhotoKind, PhotoResponse } from '@lesfric/contracts';

export type Photo = PhotoResponse;
export type { PhotoKind };

export interface AlbumApi {
  list(kind: PhotoKind, targetId: string): Promise<Photo[]>;
  /** Every picture of a day, wherever it was added from. */
  day(date: string): Promise<Photo[]>;
  /** `date` is the day a person's or a goal's picture is for. */
  add(kind: PhotoKind, targetId: string, file: File, date?: string): Promise<Photo>;
  file(id: string): Promise<Blob>;
  delete(id: string): Promise<void>;
}
