import 'server-only';
import sharp from 'sharp';

/** Vercel functions accept about 4.5 MB per request; stay under it. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_PIXELS = 40_000_000; // stops a tiny file that unpacks into gigabytes
const MAX_EDGE = 1600;

export class ImageError extends Error {}

/** What the bytes really are, whatever the file is called. SVG is refused: it can carry scripts. */
export function sniffImage(data: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  const b = Buffer.from(data.buffer, data.byteOffset, Math.min(data.byteLength, 16));
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

/**
 * Check an upload and re-encode it to WebP. Re-encoding shrinks phone photos,
 * fixes their rotation, and drops everything that isn't pixels, including the
 * GPS position phones store in the file.
 */
export async function processProductImage(data: Uint8Array): Promise<Buffer> {
  if (data.byteLength === 0) throw new ImageError('That file is empty.');
  if (data.byteLength > MAX_IMAGE_BYTES) throw new ImageError('Choose an image smaller than 4 MB.');
  if (!sniffImage(data)) throw new ImageError('Use a JPG, PNG or WebP image.');
  try {
    return await sharp(data, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new ImageError('That image could not be read. Try saving it again as a JPG or PNG.');
  }
}
