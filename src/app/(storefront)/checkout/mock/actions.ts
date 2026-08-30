'use server';

import { redirect } from 'next/navigation';
import { paymentsMockEnabled } from '@/env';
import { prisma } from '@/lib/prisma';
import { ingestWebhook } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';

export type MockDecision = 'success' | 'fail' | 'abandon';

/**
 * Records the simulated customer decision on the PaymentTransaction, then feeds
 * a synthetic webhook through the real ingest pipeline (signature check,
 * idempotency, server-side verify, order transition). Finally redirects to the
 * normal return page — exactly as a real provider redirect would.
 */
export async function decideMockPayment(
  provider: PaymentProviderKind,
  reference: string,
  decision: MockDecision,
): Promise<void> {
  if (!paymentsMockEnabled) redirect('/');

  const tx = await prisma.paymentTransaction.findFirst({
    where: { provider, providerReference: reference },
  });
  if (!tx) redirect('/');

  // The decision travels in the webhook payload and is persisted as a
  // PaymentWebhookEvent; MockPaymentProvider.verify() reads it back from there.
  await ingestWebhook(provider, {
    rawBody: JSON.stringify({ reference, decision }),
    headers: new Headers({ 'content-type': 'application/json' }),
  });

  redirect(`/checkout/return?ref=${encodeURIComponent(reference)}`);
}
