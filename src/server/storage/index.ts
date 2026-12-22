import 'server-only';
import { env, isProduction } from '@/env';
import { LocalStorageProvider } from './local';
import { S3StorageProvider } from './s3';
import type { StorageProvider } from './types';

export type { StorageProvider } from './types';

let instance: StorageProvider | null = null;

/** False in production until a bucket is configured: files on local disk would vanish. */
export function uploadsAvailable(): boolean {
  return env.STORAGE_DRIVER === 's3' || !isProduction;
}

export function getStorage(): StorageProvider {
  if (!uploadsAvailable()) throw new Error('Image uploads need STORAGE_DRIVER=s3 in production.');
  instance ??= env.STORAGE_DRIVER === 's3' ? new S3StorageProvider(env) : new LocalStorageProvider();
  return instance;
}
