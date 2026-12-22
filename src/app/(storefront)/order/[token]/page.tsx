import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Clock, Package, RefreshCw, XCircle } from 'lucide-react';
import { AutoRefresh, SendOnWhatsApp } from '@/components/checkout/order-live';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { ReorderButton } from '@/components/checkout/reorder-button';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/primitives';
import { formatBusiness } from '@/lib/business-time';
import { formatNaira } from '@/lib/money';
import { isPaidStatus, ORDER_STATUS_LABEL } from '@/lib/order-status';
import { maintainInBackground } from '@/server/maintenance';
import { getOrderByToken, type CustomerOrder } from '@/server/order-view';
import { getDisplaySettings } from '@/server/settings';
import { whatsappLinkForOrder } from '@/server/whatsapp';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Your order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

interface Headline {
  icon: 'done' | 'wait' | 'progress' | 'problem' | 'checking';
  title: string;
  text: string;
}

function headline(order: CustomerOrder, flags: { checking: boolean; failed: boolean }): Headline {
  const mismatch = order.transactions.some((t) => t.status === 'AMOUNT_MISMATCH');
  const refund = order.transactions.some((t) => t.status === 'REFUND_REQUESTED');
  const refunded = order.transactions.some((t) => t.status === 'REFUNDED');

  switch (order.status) {
    case 'PENDING_CONFIRMATION':
      return {
        icon: 'wait',
        title: 'Send your order on WhatsApp',
        text: 'An attendant will check what is in stock and tell you the final amount. Please do not pay until your order is confirmed.',
      };
    case 'PENDING_PAYMENT':
      if (mismatch) {
        return {
          icon: 'problem',
          title: 'We need to check your payment',
          text: 'The amount we received is different from your order total. Your money is safe. Please contact us with your order number and we will sort it out.',
        };
      }
      if (flags.checking) {
        return {
          icon: 'checking',
          title: 'Checking your payment',
          text: 'Your bank or wallet has not confirmed yet. This page updates by itself. If you have been charged, please do not pay again.',
        };
      }
      if (flags.failed) {
        return {
          icon: 'problem',
          title: 'Payment not completed',
          text: 'The payment did not go through. Your order is saved, so you can try again or choose another method.',
        };
      }
      return {
        icon: 'wait',
        title: order.confirmedAt ? 'Confirmed and ready to pay' : 'Waiting for payment',
        text: order.confirmedAt
          ? 'Everything below is available and set aside for you.'
          : 'We will start on your order as soon as it is paid for.',
      };
    case 'RECEIVED':
      return { icon: 'done', title: 'Order confirmed', text: 'We have your payment and will start on your order shortly.' };
    case 'PREPARING':
      return { icon: 'progress', title: 'Preparing your order', text: 'We are getting your items ready.' };
    case 'READY':
      return {
        icon: 'progress',
        title: 'Your order is packed',
        text: order.fulfillmentType === 'DELIVERY' ? 'It will leave for delivery soon.' : 'We will tell you the moment you can collect it.',
      };
    case 'OUT_FOR_DELIVERY':
      return { icon: 'progress', title: 'On its way', text: 'Your order has left for the address below.' };
    case 'READY_FOR_PICKUP':
      return { icon: 'done', title: 'Ready to collect', text: 'Bring your order number when you come.' };
    case 'COMPLETED':
      return { icon: 'done', title: 'Order complete', text: 'Thank you for shopping with Fadiva.' };
    case 'CANCELLED':
      return {
        icon: 'problem',
        title: 'Order cancelled',
        text: refunded
          ? 'Your refund has been sent. Banks can take a few days to show it.'
          : refund
            ? 'You are due a refund, and our team is processing it.'
            : 'This order was cancelled and nothing is owed.',
      };
    case 'EXPIRED':
      return {
        icon: 'problem',
        title: 'This order expired',
        text: 'It was not completed in time, so we released the items. If you did pay, your order will update by itself once the payment reaches us.',
      };
  }
}

const ICONS = {
  done: <CheckCircle2 className="h-9 w-9 text-success" aria-hidden="true" />,
  wait: <Clock className="h-9 w-9 text-warning" aria-hidden="true" />,
  progress: <Package className="h-9 w-9 text-accent" aria-hidden="true" />,
  problem: <XCircle className="h-9 w-9 text-danger" aria-hidden="true" />,
  checking: <RefreshCw className="h-9 w-9 text-warning" aria-hidden="true" />,
};

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ send?: string; checking?: string; failed?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const order = await getOrderByToken(token);
  if (!order) notFound();

  const settings = await getDisplaySettings();
  const awaitingConfirmation = order.status === 'PENDING_CONFIRMATION';
  const awaitingPayment = order.status === 'PENDING_PAYMENT';
  const checking = awaitingPayment && sp.checking === '1';
  const head = headline(order, { checking, failed: sp.failed === '1' });
  const whatsappHref = awaitingConfirmation ? whatsappLinkForOrder(order) : null;
  const finished = ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(order.status);
  if (checking) maintainInBackground();

  const reorderItems = order.items.flatMap((item) => {
    if (!item.productId) return [];
    const options = Array.isArray(item.selectedOptions) ? (item.selectedOptions as { valueId?: string }[]) : [];
    return [{ productId: item.productId, quantity: item.quantity, optionValueIds: options.flatMap((o) => (o.valueId ? [o.valueId] : [])) }];
  });

  return (
    <div className="container-page py-8 sm:py-12">
      {!finished && <AutoRefresh everySeconds={checking ? 6 : 45} maxTimes={checking ? 30 : 80} />}
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-start gap-4">
          <div className="shrink-0">{ICONS[head.icon]}</div>
          <div>
            <h1 className="text-xl leading-snug sm:text-2xl">{head.title}</h1>
            <p className="mt-2 text-muted">{head.text}</p>
          </div>
        </div>

        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <span>
            Order number <strong className="ml-1 select-all text-base tracking-wide">{order.orderNumber}</strong>
          </span>
          <span className="text-muted">Placed {formatBusiness(order.placedAt, 'd MMM yyyy, h:mm a')}</span>
        </Card>

        {awaitingConfirmation && (
          <Card className="space-y-4 p-4 sm:p-5">
            {whatsappHref ? (
              <>
                <SendOnWhatsApp href={whatsappHref} orderNumber={order.orderNumber} openNow={sp.send === '1'} />
                <p className="text-sm text-muted">
                  The message has your order number and items. It does not include your phone, email or address. Once an
                  attendant confirms, you can pay from this page.
                </p>
              </>
            ) : (
              <p className="text-sm">
                We have your order. An attendant will contact you to confirm it.{' '}
                <Link href="/contact" className="text-accent underline">Contact us</Link>
              </p>
            )}
          </Card>
        )}

        {awaitingPayment && (
          <Card className="space-y-3 p-4 sm:p-5">
            {!checking && (
              <Link
                href={`/checkout/payment/${order.accessToken}`}
                className={buttonClass({ size: 'lg', className: 'w-full sm:w-auto' })}
              >
                Pay {formatNaira(order.totalKobo)}
              </Link>
            )}
            {order.expiresAt && (
              <p className="text-sm text-muted">
                Your items are held for you until {formatBusiness(order.expiresAt, 'h:mm a, d MMM')}.
              </p>
            )}
            {checking && (
              <Link
                href={`/checkout/payment/${order.accessToken}`}
                className="inline-flex min-h-11 items-center text-sm text-accent hover:underline"
              >
                I didn&apos;t pay. Try again
              </Link>
            )}
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="p-4 text-sm">
            <h2 className="text-base">{order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}</h2>
            {order.fulfillmentType === 'DELIVERY' ? (
              <>
                <p className="mt-2">
                  {[order.deliveryLine1, order.deliveryLine2, order.deliveryArea, order.deliveryCity].filter(Boolean).join(', ')}
                </p>
                {order.deliveryLandmark && <p className="text-muted">Near {order.deliveryLandmark}</p>}
                {!finished && settings.deliveryEstimateText && (
                  <p className="mt-2 text-muted">{settings.deliveryEstimateText}</p>
                )}
              </>
            ) : (
              <>
                {order.pickupSlot && (
                  <p className="mt-2 font-medium">{formatBusiness(order.pickupSlot, 'EEEE d MMMM, h:mm a')}</p>
                )}
                <p className="mt-1">{order.pickupLocation?.name}</p>
                <p className="text-muted">
                  {[order.pickupLocation?.line1, order.pickupLocation?.line2, order.pickupLocation?.city].filter(Boolean).join(', ')}
                </p>
              </>
            )}
          </Card>
          <Card className="p-4 text-sm">
            <h2 className="text-base">Contact</h2>
            <p className="mt-2">{order.customerName}</p>
            <p className="break-all text-muted">{order.guestEmail}</p>
            <p className="text-muted">{order.guestPhone}</p>
          </Card>
        </div>

        <OrderSummaryCard order={order} totalLabel={awaitingConfirmation ? 'Estimated total' : 'Total'} />

        <Card className="p-4 sm:p-5">
          <h2 className="text-base">Progress</h2>
          <ol className="mt-3 space-y-2 text-sm">
            {order.statusEvents.map((e) => (
              <li key={e.id} className="flex gap-4">
                <time dateTime={e.createdAt.toISOString()} className="w-28 shrink-0 text-muted">
                  {formatBusiness(e.createdAt, 'd MMM, h:mm a')}
                </time>
                <span>{ORDER_STATUS_LABEL[e.status]}</span>
              </li>
            ))}
          </ol>
        </Card>

        <div className="flex flex-wrap items-start justify-between gap-4">
          {(finished || isPaidStatus(order.status)) && reorderItems.length > 0 && <ReorderButton items={reorderItems} />}
          <p className="text-sm text-muted">
            Keep this page&apos;s link private. Need help?{' '}
            <Link href="/contact" className="text-accent hover:underline">Contact us</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
