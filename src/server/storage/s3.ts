import 'server-only';
import { AwsClient } from 'aws4fetch';
import type { Env } from '@/env';
import type { PutObjectInput, StorageProvider, StoredFile } from './types';
import { objectKey } from './key';

type S3Config = Pick<
  Env,
  'S3_ENDPOINT' | 'S3_REGION' | 'S3_BUCKET' | 'S3_ACCESS_KEY_ID' | 'S3_SECRET_ACCESS_KEY' | 'S3_PUBLIC_HOST'
>;

/**
 * Any S3-compatible bucket; built for Cloudflare R2.
 *
 *   S3_ENDPOINT     https://<account-id>.r2.cloudflarestorage.com
 *   S3_REGION       auto
 *   S3_PUBLIC_HOST  the bucket's custom domain, e.g. images.fadiva.com
 */
export class S3StorageProvider implements StorageProvider {
  private readonly client: AwsClient;
  constructor(private readonly config: S3Config) {
    this.client = new AwsClient({
      accessKeyId: config.S3_ACCESS_KEY_ID,
      secretAccessKey: config.S3_SECRET_ACCESS_KEY,
      service: 's3',
      region: config.S3_REGION || 'auto',
    });
  }

  private objectUrl(key: string): string {
    return `${this.config.S3_ENDPOINT.replace(/\/+$/, '')}/${this.config.S3_BUCKET}/${key}`;
  }

  async put(input: PutObjectInput): Promise<StoredFile> {
    const key = objectKey(input.prefix, input.filename);
    const res = await this.client.fetch(this.objectUrl(key), {
      method: 'PUT',
      headers: {
        'Content-Type': input.contentType,
        // Keys are never reused, so browsers and the CDN can keep them forever.
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body: new Uint8Array(input.data),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Storage refused the upload (${res.status})`);
    return { key, url: this.publicUrl(key), size: input.data.byteLength, contentType: input.contentType };
  }

  async delete(key: string): Promise<void> {
    const res = await this.client.fetch(this.objectUrl(key), { method: 'DELETE', signal: AbortSignal.timeout(20_000) });
    if (!res.ok && res.status !== 404) throw new Error(`Storage refused the delete (${res.status})`);
  }

  publicUrl(key: string): string {
    return `https://${this.config.S3_PUBLIC_HOST}/${key}`;
  }
}
