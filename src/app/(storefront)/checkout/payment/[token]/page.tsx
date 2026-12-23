import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BankTransferCard } from '@/components/checkout/bank-transfer-card';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { PaymentMethodPicker } from '@/components/checkout/payment-method-picker';
import { Card } from '@/components/ui/primitives';
import { bankDetails } from '@/lib/bank-details';
import { formatBusiness } from '@/lib/business-time';
import { getOrderByToken } from '@/server/order-view';
import { configuredProviders, paymentsAreMocked } from '@/server/payments/registry';
import { getSettings } from '@/server/settings';
import { whatsappContactLink } from '@/server/whatsapp';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata: Metadata = { title: 'Payment', robots: { index: false } };

export default async function PaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order) notFound();
  if (order.status !== 'PENDING_PAYMENT') redirect(`/order/${token}`);

  const available = configuredProviders();
  // Staff can only record a transfer against a WhatsApp order they confirmed.
  const bank =
    order.channel === 'WHATSAPP' && order.confirmedAt ? bankDetails(await getSettings()) : null;
  const chat = whatsappContactLink();
  const message = `Hello Fadiva, I have paid for order ${order.orderNumber} by bank transfer.`;

  return (
    <div className="container-page py-8 sm:py-10">
      <h1 className="text-2xl sm:text-3xl">Pay for your order</h1>
      <p className="mt-2 text-sm text-muted">
        Order {order.orderNumber} · {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
      </p>

      <div className="mt-6 grid gap-6 lg:mt-8 lg:grid-cols-[1fr_360px] lg:gap-8">
        <div className="space-y-6">
          {bank && (
            <BankTransferCard
              bank={bank}
              totalKobo={order.totalKobo}
              orderNumber={order.orderNumber}
              whatsappHref={chat && `${chat}?text=${encodeURIComponent(message)}`}
            />
          )}
          {(available.length > 0 || !bank) && (
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg sm:text-xl">{bank ? 'Or pay online' : 'Choose how to pay'}</h2>
              <p className="mt-2 text-sm text-muted">
                You&apos;ll pay on the provider&apos;s secure page, then come back here.
              </p>
              <div className="mt-5">
                {available.length === 0 ? (
                  <p
                    role="alert"
                    className="rounded-card border border-danger/40 bg-danger/10 p-3 text-sm"
                  >
                    Online payment is not available right now. Your order is saved. Please{' '}
                    <Link href="/contact" className="text-accent underline">
                      contact us
                    </Link>{' '}
                    to finish it.
                  </p>
                ) : (
                  <PaymentMethodPicker
                    token={token}
                    available={available}
                    mocked={paymentsAreMocked}
                  />
                )}
              </div>
            </Card>
          )}
          {order.expiresAt && (
            <p className="text-sm text-muted">
              Your items are held for you until {formatBusiness(order.expiresAt, 'h:mm a, d MMM')}.{' '}
              <Link href={`/order/${token}`} className="text-accent underline">
                Back to your order
              </Link>
            </p>
          )}
        </div>

        <OrderSummaryCard order={order} />
      </div>
    </div>
  );
}
