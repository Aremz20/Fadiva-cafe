import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { PaymentMethodPicker } from '@/components/checkout/payment-method-picker';
import { Card } from '@/components/ui/primitives';
import { formatBusiness } from '@/lib/business-time';
import { getOrderByToken } from '@/server/order-view';
import { configuredProviders, paymentsAreMocked } from '@/server/payments/registry';
import { getDisplaySettings } from '@/server/settings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata: Metadata = { title: 'Payment', robots: { index: false } };

export default async function PaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order) notFound();
  if (order.status !== 'PENDING_PAYMENT') redirect(`/order/${token}`);

  const settings = await getDisplaySettings();
  const available = configuredProviders();

  return (
    <div className="container-page py-8 sm:py-10">
      <h1 className="text-2xl sm:text-3xl">Pay for your order</h1>
      <p className="mt-2 text-sm text-muted">
        Order {order.orderNumber} · {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
      </p>

      <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[1fr_360px] lg:gap-8">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg sm:text-xl">Choose how to pay</h2>
          <p className="mt-2 text-sm text-muted">
            You&apos;ll pay on the provider&apos;s secure page, then come back here.
          </p>
          <div className="mt-5">
            {available.length === 0 ? (
              <p role="alert" className="rounded-card border border-danger/40 bg-danger/10 p-3 text-sm">
                Online payment is not available right now. Your order is saved. Please{' '}
                <Link href="/contact" className="text-accent underline">
                  contact us
                </Link>{' '}
                to finish it.
              </p>
            ) : (
              <PaymentMethodPicker token={token} available={available} mocked={paymentsAreMocked} />
            )}
          </div>
          {order.expiresAt && (
            <p className="mt-5 text-sm text-muted">
              Your items are held for you until {formatBusiness(order.expiresAt, 'h:mm a, d MMM')}.
            </p>
          )}
          <p className="mt-2 text-xs text-muted">{settings.pricesSubjectToChangeNote}</p>
        </Card>

        <OrderSummaryCard order={order} />
      </div>
    </div>
  );
}
