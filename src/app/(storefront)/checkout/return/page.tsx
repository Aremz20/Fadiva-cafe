import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { confirmPaymentByReference, errorText } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';
import { limits } from '@/server/rate-limit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata: Metadata = { title: 'Checking your payment', robots: { index: false } };

/**
 * Where the provider's hosted checkout sends the browser back to. The redirect
 * proves nothing: we ask the provider's API ourselves (idempotent with the
 * webhook), then show the customer their order page, which says where things
 * stand and refreshes itself while a payment is still being confirmed.
 *
 * Some providers add their own parameters, or a second `ref`; use the first.
 */
export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[] }>;
}) {
  const { ref } = await searchParams;
  const reference = (Array.isArray(ref) ? ref[0] : ref)?.trim();
  if (!reference || reference.length > 100) redirect('/track');

  const transaction = await prisma.paymentTransaction.findFirst({
    where: { providerReference: reference, provider: { not: 'MANUAL' } },
    select: { provider: true, order: { select: { accessToken: true } } },
  });
  if (!transaction) redirect('/track');

  let outcome = 'pending';
  if ((await limits.paymentReturn(reference)).ok) {
    try {
      ({ outcome } = await confirmPaymentByReference(transaction.provider as PaymentProviderKind, reference));
    } catch (err) {
      console.error('[payment] return check failed', errorText(err)); // webhook or reconciliation will finish it
    }
  }
  const page = `/order/${transaction.order.accessToken}`;
  redirect(outcome === 'pending' ? `${page}?checking=1` : outcome === 'failed' ? `${page}?failed=1` : page);
}
