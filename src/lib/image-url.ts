/**
 * Which image addresses the site will display. next/image throws on any host
 * it was not configured for, so one bad URL typed in the admin used to take
 * down the whole section page. Saving and rendering both check here.
 */
export function isUsableImageUrl(url: string, publicHost = process.env.NEXT_PUBLIC_IMAGE_HOST ?? ''): boolean {
  if (/^\/(uploads|images)\/[A-Za-z0-9._\-/]+$/.test(url) && !url.includes('..')) return true;
  if (!publicHost) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === publicHost;
  } catch {
    return false;
  }
}
