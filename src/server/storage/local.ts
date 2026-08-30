import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PutObjectInput, StorageProvider, StoredFile } from './types';

const UPLOAD_ROOT = path.join(process.cwd(), 'public', 'uploads');

function safeSegment(input: string): string {
  return input.replace(/[^a-z0-9._-]/gi, '-').replace(/-+/g, '-').toLowerCase();
}

/**
 * Writes uploads to `/public/uploads/<prefix>/<uuid>-<name>` and returns a
 * root-relative URL (`/uploads/...`). Keys are the path relative to the upload
 * root so a future S3 provider can use the same key shape.
 */
export class LocalStorageProvider implements StorageProvider {
  async put(input: PutObjectInput): Promise<StoredFile> {
    const prefix = safeSegment(input.prefix) || 'misc';
    const ext = safeSegment(path.extname(input.filename)) || '';
    const base = safeSegment(path.basename(input.filename, path.extname(input.filename))).slice(0, 40);
    const key = path.posix.join(prefix, `${randomUUID()}-${base}${ext}`);

    const absPath = path.join(UPLOAD_ROOT, key);
    await mkdir(path.dirname(absPath), { recursive: true });
    const data = Buffer.isBuffer(input.data) ? input.data : Buffer.from(input.data);
    await writeFile(absPath, data);

    return {
      key,
      url: this.publicUrl(key),
      size: data.byteLength,
      contentType: input.contentType,
    };
  }

  async delete(key: string): Promise<void> {
    const absPath = path.join(UPLOAD_ROOT, key);
    // Guard against path traversal.
    if (!absPath.startsWith(UPLOAD_ROOT)) throw new Error('Invalid storage key');
    await unlink(absPath).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }

  publicUrl(key: string): string {
    return `/uploads/${key}`;
  }
}

/** Stable content hash — handy for de-duplicating identical uploads later. */
export function contentHash(data: Buffer | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}
