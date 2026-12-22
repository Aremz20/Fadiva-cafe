/** Longest side the shop ever shows; the server resizes to the same (server/images.ts). */
const MAX_EDGE = 1600;
/** Files below this upload quickly as they are. */
const SMALL_ENOUGH = 1.5 * 1024 * 1024;

/**
 * Shrink a camera photo in the browser before uploading. Phone photos are often
 * 5 to 12 MB, which the server refuses, and slow to send on mobile data.
 * Returns the original if it is already small or this browser can't read it;
 * the server then decides.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= SMALL_ENOUGH) return file;
  try {
    const bitmap = await createImageBitmap(file); // applies the camera's rotation
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff'; // JPEG has no transparency; without this it turns black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    return blob && blob.size < file.size ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}
