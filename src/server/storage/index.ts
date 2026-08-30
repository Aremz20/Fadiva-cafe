import 'server-only';
import { env } from '@/env';
import { LocalStorageProvider } from './local';
import type { StorageProvider } from './types';

export type { StorageProvider } from './types';

/**
 * Swapping storage backends is a config change, not a rewrite: implement the
 * `StorageProvider` interface and register it here. `s3` intentionally falls
 * back to local with a warning until the S3 client is wired in (see local.ts
 * note) so the app never hard-crashes on a misconfigured deploy.
 */
let instance: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  if (instance) return instance;

  switch (env.STORAGE_DRIVER) {
    case 's3':
      // eslint-disable-next-line no-console
      console.warn(
        '[storage] STORAGE_DRIVER=s3 but the S3 provider is not implemented yet — using local. ' +
          'Add S3Provider in src/server/storage/s3.ts and register it here.',
      );
      instance = new LocalStorageProvider();
      break;
    case 'local':
    default:
      instance = new LocalStorageProvider();
  }
  return instance;
}
