import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { Card } from '@/components/ui/primitives';
import { getOrderByNumber } from '@/server/order-view';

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

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl">Pay for your order</h1>
      <p className="mt-2 text-sm text-muted">
        Order {order.orderNumber} · {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <Card className="p-6">
          <h2 className="text-xl">Choose a payment method</h2>
          {/* Step 5–6 wire these to the PaymentProvider abstraction. */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-card border border-border p-4 opacity-60">
              <span className="font-medium">OPay</span>
              <p className="mt-1 text-xs text-muted">Card, bank transfer, OPay wallet</p>
            </div>
            <div className="rounded-card border border-border p-4 opacity-60">
              <span className="font-medium">Moniepoint</span>
              <p className="mt-1 text-xs text-muted">Card, bank transfer, USSD</p>
            </div>
          </div>
          <p className="mt-4 rounded-card border border-border bg-surface-2 p-3 text-sm text-muted">
            Payment processing (OPay &amp; Moniepoint, sandbox first) is wired up in the next build
            step. Your order is saved as <strong>awaiting payment</strong> and will appear in the
            admin dashboard.
          </p>
          <Link href="/" className="mt-4 inline-block text-sm text-accent hover:underline">
            Continue shopping
          </Link>
        </Card>

        <OrderSummaryCard order={order} />
      </div>
    </div>
  );
}
