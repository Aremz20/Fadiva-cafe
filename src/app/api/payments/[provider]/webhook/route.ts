import { NextResponse } from 'next/server';
import { errorText, ingestWebhook } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';

/**
 * Payment webhook receiver.
 *
 *   POST /api/payments/opay/webhook
 *   POST /api/payments/monnify/webhook
 *
 * The heavy lifting (signature check, idempotency, server-side verify, order
 * transition) is in ingestWebhook(); this handler only marshals the request.
 *
 * Failures answer 5xx on purpose: that is what makes the provider try again.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BODY_BYTES = 64 * 1024;

const SLUG_TO_KIND: Record<string, PaymentProviderKind> = {
  opay: 'OPAY',
  monnify: 'MONNIFY',
  moniepoint: 'MONNIFY',
};

export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const kind = SLUG_TO_KIND[provider.toLowerCase()];
  if (!kind) return NextResponse.json({ ok: false, error: 'unknown provider' }, { status: 404 });

  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'payload too large' }, { status: 413 });
  }
  const rawBody = await request.text();
  if (rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false, error: 'payload too large' }, { status: 413 });
  }

  try {
    const result = await ingestWebhook(kind, { rawBody, headers: request.headers });
    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    console.error(`[webhook:${kind}] processing failed, asking for a retry:`, errorText(err));
    return NextResponse.json({ ok: false, error: 'temporary failure' }, { status: 500 });
  }
}
