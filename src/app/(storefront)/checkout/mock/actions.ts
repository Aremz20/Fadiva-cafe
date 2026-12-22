'use server';

import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { paymentsMockEnabled } from '@/env';
import { prisma } from '@/lib/prisma';
import { mockWebhook } from '@/server/payments/mock';
import { ingestWebhook } from '@/server/payments/service';

export type MockDecision = 'success' | 'underpay' | 'fail' | 'abandon';

const schema = z.object({
  provider: z.enum(['OPAY', 'MONNIFY']),
  reference: z.string().min(8).max(100),
  decision: z.enum(['success', 'underpay', 'fail', 'abandon']),
});

/**
 * Local development only. Feeds the chosen outcome through the real ingest
 * pipeline (signature check, idempotency, server-side verify, order change),
 * then goes to the normal return page, as a real provider redirect would.
 */
export async function decideMockPayment(provider: string, reference: string, decision: MockDecision): Promise<void> {
  if (!paymentsMockEnabled) notFound();
  const input = schema.parse({ provider, reference, decision });

  const tx = await prisma.paymentTransaction.findUnique({
    where: { provider_providerReference: { provider: input.provider, providerReference: input.reference } },
    select: { id: true },
  });
  if (!tx) notFound();

  await ingestWebhook(input.provider, mockWebhook({ reference: input.reference, decision: input.decision }));
  redirect(`/checkout/return?ref=${encodeURIComponent(input.reference)}`);
}
