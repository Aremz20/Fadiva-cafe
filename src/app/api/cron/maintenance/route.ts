import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { env } from '@/env';
import { runMaintenance } from '@/server/maintenance';

/**
 * Scheduled every 15 minutes by vercel.json: re-checks unfinished payments,
 * expires unpaid orders and releases their stock.
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET`. Without a secret set the
 * endpoint stays shut rather than open.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorised(header: string | null): boolean {
  if (!env.CRON_SECRET || !header) return false;
  const [given, wanted] = [Buffer.from(header), Buffer.from(`Bearer ${env.CRON_SECRET}`)];
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

export async function GET(request: Request) {
  if (!env.CRON_SECRET) {
    return NextResponse.json({ ok: false, error: 'CRON_SECRET is not set' }, { status: 503 });
  }
  if (!authorised(request.headers.get('authorization'))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  return NextResponse.json({ ok: true, ...(await runMaintenance()) });
}
