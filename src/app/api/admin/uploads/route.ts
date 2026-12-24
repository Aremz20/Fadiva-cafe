import { NextResponse } from 'next/server';
import { canManageSection, getStaffUser } from '@/lib/auth-helpers';
import { prisma } from '@/lib/prisma';
import { ImageError, MAX_IMAGE_BYTES, processProductImage } from '@/server/images';
import { limits } from '@/server/rate-limit';
import { getStorage, uploadsAvailable } from '@/server/storage';

/** Product photo upload for staff. Answers with the URL to save on the product. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SECTIONS = ['SUPERMARKET', 'CAFE', 'BAKERY', 'RESTAURANT'] as const;
const fail = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status });

function sameOrigin(h: Headers): boolean {
  const origin = h.get('origin');
  const host = h.get('x-forwarded-host') ?? h.get('host');
  try {
    return Boolean(origin && host && new URL(origin).host === host);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  // Server Actions check the origin for us; a route handler has to do it itself.
  if (!sameOrigin(request.headers)) return fail(403, 'Forbidden');

  const user = await getStaffUser();
  if (!user) return fail(401, 'Please sign in again.');
  if (!uploadsAvailable()) return fail(503, 'Image uploads are not set up yet. Ask an administrator to configure storage.');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES + 16_384) {
    return fail(413, 'Choose an image smaller than 4 MB.');
  }
  if (!(await limits.upload(user.id)).ok) return fail(429, 'Too many uploads. Wait a few minutes and try again.');

  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const section = SECTIONS.find((s) => s === form?.get('section'));
  if (!section || !(file instanceof File)) return fail(400, 'Choose an image to upload.');
  if (!canManageSection(user, section)) return fail(403, 'You cannot manage this section.');

  try {
    const data = await processProductImage(new Uint8Array(await file.arrayBuffer()));
    const stored = await getStorage().put({
      prefix: `products/${section.toLowerCase()}`,
      filename: `${file.name.replace(/\.[^.]*$/, '')}.webp`,
      contentType: 'image/webp',
      data,
    });
    await prisma.auditLog.create({
      data: { actorId: user.id, action: 'image.uploaded', entity: 'Image', entityId: stored.key, meta: { size: stored.size } },
    });
    return NextResponse.json({ ok: true, url: stored.url });
  } catch (err) {
    if (err instanceof ImageError) return fail(422, err.message);
    console.error('[upload] failed', err);
    return fail(502, 'The image could not be saved. Please try again.');
  }
}
