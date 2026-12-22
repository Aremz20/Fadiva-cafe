import 'server-only';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { objectKey } from './key';
import type { PutObjectInput, StorageProvider, StoredFile } from './types';

const UPLOAD_ROOT = path.join(process.cwd(), 'public', 'uploads');

/** Development only: writes to /public/uploads. Vercel's disk is read-only and temporary. */
export class LocalStorageProvider implements StorageProvider {
  async put(input: PutObjectInput): Promise<StoredFile> {
    const key = objectKey(input.prefix, input.filename);
    const absPath = path.join(UPLOAD_ROOT, key);
    await mkdir(path.dirname(absPath), { recursive: true });
    await writeFile(absPath, input.data);
    return { key, url: this.publicUrl(key), size: input.data.byteLength, contentType: input.contentType };
  }

  async delete(key: string): Promise<void> {
    const absPath = path.resolve(UPLOAD_ROOT, key);
    if (!absPath.startsWith(UPLOAD_ROOT + path.sep)) throw new Error('Invalid storage key');
    await unlink(absPath).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }

  publicUrl(key: string): string {
    return `/uploads/${key}`;
  }
}
