import { notFound } from 'next/navigation';
import { MockCheckout } from '@/components/checkout/mock-checkout';
import { prisma } from '@/lib/prisma';
import { formatNaira } from '@/lib/money';
import { paymentsAreMocked } from '@/server/payments/registry';
import type { PaymentProviderKind } from '@/server/payments/types';

export const dynamic = 'force-dynamic';

/**
 * Simulated hosted-checkout page for local development. 404s in every production
 * build (see mockAllowed() in src/env.ts), whatever the configuration. Stands in
 * for the OPay / Monnify hosted payment UI so the full pipeline can be tested.
 */
export default async function MockCheckoutPage({
  params,
}: {
  params: Promise<{ provider: string; reference: string }>;
}) {
  if (!paymentsAreMocked) notFound();
  const { provider, reference } = await params;
  const kind = provider.toUpperCase() as PaymentProviderKind;
  if (kind !== 'OPAY' && kind !== 'MONNIFY') notFound();

  const decoded = decodeURIComponent(reference);
  const tx = await prisma.paymentTransaction.findFirst({
    where: { provider: kind, providerReference: decoded },
    include: { order: true },
  });
  if (!tx) notFound();

  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-md rounded-card border border-border bg-surface-2 p-6 shadow-card">
        <p className="text-sm text-muted">{kind === 'OPAY' ? 'OPay' : 'Moniepoint'} · simulated checkout</p>
        <h1 className="mt-2 text-2xl">{formatNaira(tx.amountKobo)}</h1>
        <p className="mt-1 text-sm text-muted">
          Order {tx.order.orderNumber} · <span className="break-all">ref {decoded}</span>
        </p>
        <div className="mt-6">
          <MockCheckout provider={kind} reference={decoded} />
        </div>
        <p className="mt-4 text-xs text-muted">
          This page does not exist in production. It exercises the real webhook + verification code
          paths with a chosen outcome.
        </p>
      </div>
    </div>
  );
}
