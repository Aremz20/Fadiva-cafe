import type { Metadata } from 'next';
import Link from 'next/link';
import { format } from 'date-fns';
import { CheckCircle2, Clock, Package, XCircle } from 'lucide-react';
import { OrderSummaryCard } from '@/components/checkout/order-summary-card';
import { ReorderButton, type ReorderLine } from '@/components/checkout/reorder-button';
import { Badge, Card, Input, Label } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { prisma } from '@/lib/prisma';
import { ORDER_STATUS_LABEL } from '@/server/order-view';
import { sectionSlug } from '@/server/catalog';

export const metadata: Metadata = { title: 'Track your order' };
export const dynamic = 'force-dynamic';

const DONE_STATUSES = new Set(['COMPLETED']);
const FAIL_STATUSES = new Set(['CANCELLED']);

export default async function TrackOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; email?: string }>;
}) {
  const { order: orderNumber, email } = await searchParams;

  const order =
    orderNumber && email
      ? await prisma.order.findFirst({
          where: {
            orderNumber: orderNumber.trim(),
            guestEmail: { equals: email.trim(), mode: 'insensitive' },
          },
          include: {
            items: { include: { product: { select: { slug: true, isAvailable: true, trackInventory: true, stockOnHand: true } } } },
            pickupLocation: true,
            statusEvents: { orderBy: { createdAt: 'asc' } },
          },
        })
      : null;

  const notFound = Boolean(orderNumber && email && !order);

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl">Track your order</h1>
        <p className="mt-2 text-sm text-muted">
          Enter your order number and the email you used at checkout. No account needed.
        </p>

        <Card className="mt-6 p-5">
          <form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <Label htmlFor="order">Order number</Label>
              <Input id="order" name="order" defaultValue={orderNumber} placeholder="FDV-20260830-0001" required />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" defaultValue={email} required />
            </div>
            <Button type="submit">Find order</Button>
          </form>
        </Card>

        {notFound && (
          <p className="mt-4 rounded-card border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
            We couldn&apos;t find an order with that number and email. Check both and try again.
          </p>
        )}

        {order && (
          <div className="mt-8 space-y-5">
            <div className="flex items-center gap-3">
              {DONE_STATUSES.has(order.status) ? (
                <CheckCircle2 className="h-7 w-7 text-success" />
              ) : FAIL_STATUSES.has(order.status) ? (
                <XCircle className="h-7 w-7 text-danger" />
              ) : order.status === 'PENDING_PAYMENT' ? (
                <Clock className="h-7 w-7 text-warning" />
              ) : (
                <Package className="h-7 w-7 text-accent" />
              )}
              <div>
                <div className="text-lg">{order.orderNumber}</div>
                <Badge
                  tone={
                    order.status === 'PENDING_PAYMENT'
                      ? 'warning'
                      : FAIL_STATUSES.has(order.status)
                        ? 'danger'
                        : DONE_STATUSES.has(order.status)
                          ? 'success'
                          : 'gold'
                  }
                >
                  {ORDER_STATUS_LABEL[order.status]}
                </Badge>
              </div>
            </div>

            {order.status === 'PENDING_PAYMENT' && (
              <Card className="p-4 text-sm">
                Payment hasn&apos;t been completed.{' '}
                <Link href={`/checkout/payment/${order.orderNumber}`} className="text-accent hover:underline">
                  Complete payment
                </Link>
                .
              </Card>
            )}

            <Card className="p-4 text-sm">
              <p className="eyebrow normal-case">
                {order.fulfillmentType === 'DELIVERY' ? 'Delivery' : 'Pickup'}
              </p>
              {order.fulfillmentType === 'DELIVERY' ? (
                <p className="mt-1 text-muted">
                  {[order.deliveryLine1, order.deliveryArea, order.deliveryCity].filter(Boolean).join(', ')} · typically
                  45–90 min after payment
                </p>
              ) : (
                <p className="mt-1 text-muted">
                  {order.pickupLocation?.name}
                  {order.pickupSlot ? ` · ${format(order.pickupSlot, 'EEE d MMM, h:mm a')}` : ''}
                </p>
              )}
            </Card>

            <ol className="space-y-2 text-sm">
              {order.statusEvents.map((e) => (
                <li key={e.id} className="flex gap-3">
                  <span className="w-28 shrink-0 text-xs text-muted">{format(e.createdAt, 'd MMM HH:mm')}</span>
                  <span>{ORDER_STATUS_LABEL[e.status] ?? e.status}</span>
                </li>
              ))}
            </ol>

            <OrderSummaryCard order={order} />

            <ReorderButton
              lines={order.items.map<ReorderLine>((item) => {
                const opts = Array.isArray(item.selectedOptions)
                  ? (item.selectedOptions as { optionName: string; valueLabel: string; priceDeltaKobo: number }[])
                  : [];
                return {
                  productId: item.productId ?? '',
                  slug: item.product?.slug ?? '',
                  section: sectionSlug(item.section),
                  name: item.nameSnapshot,
                  unitPriceKobo: item.unitPriceKobo,
                  optionsTotalKobo: item.optionsTotalKobo,
                  quantity: item.quantity,
                  available: Boolean(item.product?.isAvailable && item.productId),
                  maxQuantity: item.product?.trackInventory ? item.product.stockOnHand : undefined,
                  selectedOptions: opts.map((o, i) => ({
                    optionId: `${item.id}-${i}`,
                    optionName: o.optionName,
                    valueId: `${item.id}-${i}`,
                    valueLabel: o.valueLabel,
                    priceDeltaKobo: o.priceDeltaKobo,
                  })),
                };
              })}
            />
          </div>
        )}
      </div>
    </div>
  );
}
