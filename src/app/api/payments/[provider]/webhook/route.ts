import { NextResponse } from 'next/server';
import { ingestWebhook } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';

/**
 * Payment webhook receiver.
 *
 *   POST /api/payments/opay/webhook
 *   POST /api/payments/monnify/webhook
 *
 * Runs on the Node runtime so we can read the raw body for HMAC verification.
 * The heavy lifting (signature check, idempotency, server-side verify, order
 * transition) is in ingestWebhook(); this handler only marshals the request.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SLUG_TO_KIND: Record<string, PaymentProviderKind> = {
  opay: 'OPAY',
  monnify: 'MONNIFY',
  moniepoint: 'MONNIFY',
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  const kind = SLUG_TO_KIND[provider.toLowerCase()];
  if (!kind) return NextResponse.json({ ok: false, error: 'unknown provider' }, { status: 404 });

  const rawBody = await request.text();

  try {
    const result = await ingestWebhook(kind, { rawBody, headers: request.headers });
    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    console.error(`[webhook:${kind}] unhandled error`, err);
    // 200 so the provider doesn't hammer retries on our bug; we log + reconcile.
    return NextResponse.json({ ok: false, error: 'internal error' }, { status: 200 });
  }
}
