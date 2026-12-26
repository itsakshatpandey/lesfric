import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface FileStore {
  write(userId: string, id: string, bytes: Uint8Array): Promise<void>;
  read(userId: string, id: string): Promise<Uint8Array>;
  remove(userId: string, ids: readonly string[]): Promise<void>;
}

export class DiskFileStore implements FileStore {
  constructor(private readonly root: string) {}

  private path(userId: string, id: string) {
    return join(this.root, userId, 'files', id);
  }

  async write(userId: string, id: string, bytes: Uint8Array) {
    await mkdir(join(this.root, userId, 'files'), { recursive: true, mode: 0o700 });
    await writeFile(this.path(userId, id), bytes, { mode: 0o600 });
  }

  read(userId: string, id: string) {
    return readFile(this.path(userId, id));
  }

  async remove(userId: string, ids: readonly string[]) {
    await Promise.all(ids.map((id) => rm(this.path(userId, id), { force: true })));
  }
}
