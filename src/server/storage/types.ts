export interface StoredFile {
  /** Public URL the browser can load (relative for local, absolute for S3). */
  url: string;
  /** Key/path used to delete the object later. */
  key: string;
  size: number;
  contentType: string;
}

export interface PutObjectInput {
  /** Logical folder, e.g. "products", "categories". */
  prefix: string;
  filename: string;
  contentType: string;
  data: Buffer | Uint8Array;
}

export interface StorageProvider {
  put(input: PutObjectInput): Promise<StoredFile>;
  delete(key: string): Promise<void>;
  /** Resolve a stored key back to a public URL. */
  publicUrl(key: string): string;
}
