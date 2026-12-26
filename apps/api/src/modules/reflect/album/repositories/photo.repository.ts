import type { Photo, PhotoTarget } from '../domain/types.js';

export interface PhotoRepository {
  /** Oldest first. */
  list(userId: string, target: PhotoTarget): Promise<Photo[]>;
  /** Pictures of any of these things. Oldest first. */
  listFor(userId: string, targets: readonly PhotoTarget[]): Promise<Photo[]>;
  /** Pictures of any of these things, or dated `date`. Oldest first. */
  listOnDay(userId: string, date: string, targets: readonly PhotoTarget[]): Promise<Photo[]>;
  findById(userId: string, id: string): Promise<Photo | null>;
  insert(photo: Omit<Photo, 'createdAt'>): Promise<Photo>;
  delete(userId: string, ids: readonly string[]): Promise<void>;
  /** Everything with pictures, once each. */
  targets(userId: string): Promise<PhotoTarget[]>;
}
