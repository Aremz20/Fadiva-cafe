import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Clock, XCircle } from 'lucide-react';
import { Card } from '@/components/ui/primitives';
import { confirmPaymentByReference } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';

export const dynamic = 'force-dynamic';

/**
 * Where the provider's hosted checkout sends the browser back to. The redirect
 * is NEVER trusted on its own — we call the server-side verify here (idempotent
 * with the webhook) and act on its result.
 */
export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  if (!ref) redirect('/');

  // Reference format: FDV-<orderNumber>-<PROVIDER>
  const kind: PaymentProviderKind = ref.toUpperCase().endsWith('-MONNIFY') ? 'MONNIFY' : 'OPAY';

  const result = await confirmPaymentByReference(kind, ref).catch(() => ({
    outcome: 'pending' as const,
    orderNumber: undefined,
  }));

  if ((result.outcome === 'paid' || result.outcome === 'already_paid') && result.orderNumber) {
    redirect(`/checkout/confirmation/${result.orderNumber}`);
  }

  const retryHref = result.orderNumber
    ? `/checkout/payment/${result.orderNumber}`
    : '/cart';

  return (
    <div className="container-page flex min-h-[60vh] items-center justify-center py-12">
      <Card className="w-full max-w-md p-6 text-center">
        {result.outcome === 'pending' ? (
          <>
            <Clock className="mx-auto h-10 w-10 text-warning" />
            <h1 className="mt-3 text-xl">Payment still processing</h1>
            <p className="mt-2 text-sm text-muted">
              We haven&apos;t had final confirmation from the provider yet. This page updates once
              the payment webhook arrives — you can safely close this and check your order status
              shortly.
            </p>
          </>
        ) : result.outcome === 'amount_mismatch' ? (
          <>
            <XCircle className="mx-auto h-10 w-10 text-danger" />
            <h1 className="mt-3 text-xl">Amount mismatch</h1>
            <p className="mt-2 text-sm text-muted">
              The amount confirmed didn&apos;t match your order total, so we haven&apos;t marked it
              paid. Our team has been notified. Please contact support.
            </p>
          </>
        ) : (
          <>
            <XCircle className="mx-auto h-10 w-10 text-danger" />
            <h1 className="mt-3 text-xl">Payment not completed</h1>
            <p className="mt-2 text-sm text-muted">
              The payment didn&apos;t go through. Your order is still saved — you can try again.
            </p>
          </>
        )}
        <div className="mt-5 flex justify-center gap-3">
          <Link href={retryHref} className="text-sm text-accent hover:underline">
            {result.outcome === 'pending' ? 'Check order' : 'Try again'}
          </Link>
          <Link href="/" className="text-sm text-muted hover:text-foreground">
            Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
