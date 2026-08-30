import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { PaymentMethodPicker } from '@/components/checkout/payment-method-picker';
import { Card } from '@/components/ui/primitives';
import { getOrderByNumber } from '@/server/order-view';
import { configuredProviders, paymentsAreMocked } from '@/server/payments/registry';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Payment' };

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const order = await getOrderByNumber(orderNumber);
  if (!order) notFound();
  if (order.status !== 'PENDING_PAYMENT') {
    redirect(`/checkout/confirmation/${orderNumber}`);
  }

  const available = configuredProviders();

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl">Pay for your order</h1>
      <p className="mt-2 text-sm text-muted">
        Order {order.orderNumber} · {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <Card className="p-6">
          <h2 className="text-xl">Choose a payment method</h2>
          <p className="mt-1 text-sm text-muted">
            You&apos;ll complete payment on the provider&apos;s secure page, then return here.
          </p>
          <div className="mt-5">
            {available.length === 0 ? (
              <p className="rounded-card border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
                No payment provider is configured. Add OPay / Monnify credentials to <code>.env</code>{' '}
                or set <code>PAYMENTS_MOCK=1</code> for local testing.
              </p>
            ) : (
              <PaymentMethodPicker
                orderNumber={order.orderNumber}
                available={available}
                mocked={paymentsAreMocked}
              />
            )}
          </div>
          <p className="mt-4 text-xs text-muted">
            Prices are subject to change. A flat packaging fee applies to food orders.
          </p>
        </Card>

        <OrderSummaryCard order={order} />
      </div>
    </div>
  );
}
