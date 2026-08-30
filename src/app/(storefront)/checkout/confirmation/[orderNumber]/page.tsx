import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { Badge, Card } from '@/components/ui/primitives';
import { getOrderByNumber, ORDER_STATUS_LABEL } from '@/server/order-view';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Order confirmation' };

export default async function ConfirmationPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const order = await getOrderByNumber(orderNumber);
  if (!order) notFound();

  const awaitingPayment = order.status === 'PENDING_PAYMENT';

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center gap-3">
          {awaitingPayment ? (
            <Clock className="h-8 w-8 text-warning" />
          ) : (
            <CheckCircle2 className="h-8 w-8 text-success" />
          )}
          <div>
            <h1 className="text-2xl">
              {awaitingPayment ? 'Order placed — awaiting payment' : 'Order confirmed'}
            </h1>
            <p className="text-sm text-muted">
              {order.orderNumber} · <Badge tone={awaitingPayment ? 'warning' : 'success'}>
                {ORDER_STATUS_LABEL[order.status]}
              </Badge>
            </p>
          </div>
        </div>

        {awaitingPayment && (
          <Card className="mt-6 p-4">
            <p className="text-sm">
              We haven&apos;t received payment for this order yet.{' '}
              <Link href={`/checkout/payment/${order.orderNumber}`} className="text-accent hover:underline">
                Complete payment
              </Link>
              .
            </p>
          </Card>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Card className="p-4 text-sm">
            <p className="eyebrow normal-case">Contact</p>
            <p className="mt-2">{order.customerName}</p>
            <p className="text-muted">{order.guestEmail}</p>
            <p className="text-muted">{order.guestPhone}</p>
          </Card>
          <Card className="p-4 text-sm">
            <p className="eyebrow normal-case">
              {order.fulfillmentType === 'DELIVERY' ? 'Delivery to' : 'Pickup'}
            </p>
            {order.fulfillmentType === 'DELIVERY' ? (
              <>
                <p className="mt-2">{order.deliveryLine1}</p>
                {order.deliveryLine2 && <p>{order.deliveryLine2}</p>}
                <p className="text-muted">
                  {[order.deliveryArea, order.deliveryCity].filter(Boolean).join(', ')}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Typically delivered within 45–90 minutes during opening hours.
                </p>
              </>
            ) : (
              <>
                <p className="mt-2">{order.pickupLocation?.name}</p>
                <p className="text-muted">
                  {order.pickupLocation?.line1}, {order.pickupLocation?.city}
                </p>
                {order.pickupSlot && (
                  <p className="mt-1 font-medium">
                    {format(order.pickupSlot, "EEE d MMM, h:mm a")}
                  </p>
                )}
              </>
            )}
          </Card>
        </div>

        <div className="mt-4">
          <OrderSummaryCard order={order} />
        </div>

        <div className="mt-6 flex gap-3">
          <Link href="/" className="text-sm text-accent hover:underline">
            Continue shopping
          </Link>
          <Link
            href={`/track?order=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.guestEmail ?? '')}`}
            className="text-sm text-accent hover:underline"
          >
            Track this order
          </Link>
        </div>
      </div>
    </div>
  );
}
