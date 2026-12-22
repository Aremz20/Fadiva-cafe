import { randomUUID } from 'node:crypto';
import path from 'node:path';

function safeSegment(input: string): string {
  return input
    .replace(/[^a-z0-9._-]/gi, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-+/g, '-')
    .toLowerCase();
}

/** `<prefix>/<uuid>-<name>.<ext>`, the same shape for every storage driver. */
export function objectKey(prefix: string, filename: string): string {
  const ext = safeSegment(path.extname(filename));
  const base = safeSegment(path.basename(filename, path.extname(filename))).slice(0, 40) || 'file';
  return path.posix.join(safeSegment(prefix) || 'misc', `${randomUUID()}-${base}${ext}`);
}
