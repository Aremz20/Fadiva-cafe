import Link from 'next/link';
import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { PageHeader, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { formatNaira } from '@/lib/money';
import { SECTION_META } from '@/lib/sections';
import { getOrderDetail, nextStatuses } from '@/server/admin/orders';
import { sectionSlug } from '@/server/catalog';
import { flagTransaction, updateOrderStatus } from '../actions';

export const dynamic = 'force-dynamic';

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  const order = await getOrderDetail(orderNumber);
  if (!order) notFound();

  const actions = nextStatuses(order.status, order.fulfillmentType);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`Order ${order.orderNumber}`}
        description={`${format(order.placedAt, 'd MMM yyyy, HH:mm')} · ${order.fulfillmentType.toLowerCase()}`}
        actions={
          <Link href="/admin/orders" className="text-sm text-accent hover:underline">
            All orders
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StatusPill status={order.status} />
        {order.paidAt && <span className="text-xs text-muted">Paid {format(order.paidAt, 'd MMM, HH:mm')}</span>}
      </div>

      {/* Status workflow */}
      {actions.length > 0 && (
        <div className="mb-6 rounded-lg border border-border bg-surface p-4">
          <h2 className="text-sm font-medium">Update status</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {actions.map((s) => (
              <form key={s} action={updateOrderStatus}>
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="status" value={s} />
                <button
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                    s === 'CANCELLED'
                      ? 'border border-danger/50 text-danger hover:bg-danger/10'
                      : 'bg-accent text-accent-fg hover:opacity-90'
                  }`}
                >
                  Mark {s.replace(/_/g, ' ').toLowerCase()}
                </button>
              </form>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <h2 className="mb-2 font-medium">Customer</h2>
          <p>{order.customerName}</p>
          <p className="text-muted">{order.user?.email ?? order.guestEmail}</p>
          <p className="text-muted">{order.guestPhone ?? order.deliveryPhone}</p>
          {order.customerNote && <p className="mt-2 rounded bg-surface-3 p-2 text-xs">“{order.customerNote}”</p>}
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <h2 className="mb-2 font-medium">
            {order.fulfillmentType === 'DELIVERY' ? 'Delivery address' : 'Pickup'}
          </h2>
          {order.fulfillmentType === 'DELIVERY' ? (
            <>
              <p>{order.deliveryLine1}</p>
              {order.deliveryLine2 && <p>{order.deliveryLine2}</p>}
              <p className="text-muted">
                {[order.deliveryArea, order.deliveryCity].filter(Boolean).join(', ')}
              </p>
              {order.deliveryLandmark && <p className="text-muted">Near {order.deliveryLandmark}</p>}
            </>
          ) : (
            <>
              <p>{order.pickupLocation?.name}</p>
              <p className="text-muted">{order.pickupLocation?.line1}, {order.pickupLocation?.city}</p>
              {order.pickupSlot && <p className="mt-1 font-medium">{format(order.pickupSlot, 'EEE d MMM, h:mm a')}</p>}
            </>
          )}
        </div>
      </div>

      {/* Items */}
      <div className="mt-4">
        <Table>
          <thead>
            <tr>
              <Th>Item</Th>
              <Th>Section</Th>
              <Th className="text-right">Qty</Th>
              <Th className="text-right">Unit</Th>
              <Th className="text-right">Line</Th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => {
              const opts = Array.isArray(item.selectedOptions)
                ? (item.selectedOptions as { valueLabel: string }[])
                : [];
              return (
                <tr key={item.id}>
                  <Td>
                    {item.nameSnapshot}
                    {opts.length > 0 && (
                      <span className="block text-xs text-muted">{opts.map((o) => o.valueLabel).join(', ')}</span>
                    )}
                  </Td>
                  <Td>{SECTION_META[sectionSlug(item.section)].label}</Td>
                  <Td className="text-right tabular-nums">{item.quantity}</Td>
                  <Td className="text-right tabular-nums">{formatNaira(item.unitPriceKobo + item.optionsTotalKobo)}</Td>
                  <Td className="text-right tabular-nums">{formatNaira(item.lineTotalKobo)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <dl className="ml-auto mt-3 max-w-xs space-y-1 text-sm">
          <Row label="Subtotal" value={order.subtotalKobo} />
          {order.packagingFeeKobo > 0 && <Row label="Packaging fee" value={order.packagingFeeKobo} />}
          {order.deliveryFeeKobo > 0 && <Row label="Delivery fee" value={order.deliveryFeeKobo} />}
          {order.discountKobo > 0 && <Row label="Discount" value={-order.discountKobo} />}
          <Row label="Total" value={order.totalKobo} bold />
        </dl>
      </div>

      {/* Payments */}
      <div className="mt-6">
        <h2 className="text-lg">Payments</h2>
        {order.transactions.length === 0 ? (
          <p className="text-sm text-muted">No payment attempts recorded.</p>
        ) : (
          <div className="mt-2 space-y-3">
            {order.transactions.map((t) => (
              <div key={t.id} className="rounded-lg border border-border bg-surface p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {t.provider} · {t.environment}
                  </span>
                  <StatusPill status={t.status} />
                </div>
                <p className="mt-1 text-xs text-muted">
                  Ref {t.providerReference}
                  {t.providerTransactionId ? ` · txn ${t.providerTransactionId}` : ''}
                </p>
                <p className="mt-1 text-xs">
                  Asked {formatNaira(t.amountKobo)}
                  {t.amountPaidKobo != null ? ` · paid ${formatNaira(t.amountPaidKobo)}` : ''}
                </p>
                {(t.status === 'PAID' || t.status === 'REFUND_REQUESTED') && (
                  <div className="mt-3 flex gap-2">
                    <form action={flagTransaction}>
                      <input type="hidden" name="transactionId" value={t.id} />
                      <input type="hidden" name="kind" value="refund" />
                      <button className="rounded border border-border px-2.5 py-1 text-xs hover:bg-surface-3">
                        Flag refund requested
                      </button>
                    </form>
                    <form action={flagTransaction}>
                      <input type="hidden" name="transactionId" value={t.id} />
                      <input type="hidden" name="kind" value="void" />
                      <button className="rounded border border-border px-2.5 py-1 text-xs hover:bg-surface-3">
                        Mark voided
                      </button>
                    </form>
                  </div>
                )}
              </div>
            ))}
            <p className="text-xs text-muted">
              Refunds/voids are processed in the OPay / Moniepoint dashboards. These flags track
              status here for reconciliation only.
            </p>
          </div>
        )}
      </div>

      {/* Timeline */}
      <div className="mt-6">
        <h2 className="text-lg">Timeline</h2>
        <ol className="mt-2 space-y-2 text-sm">
          {order.statusEvents.map((e) => (
            <li key={e.id} className="flex gap-3">
              <span className="w-32 shrink-0 text-xs text-muted">{format(e.createdAt, 'd MMM HH:mm')}</span>
              <span>
                <StatusPill status={e.status} />
                {e.note && <span className="ml-2 text-muted">{e.note}</span>}
                {e.actor && <span className="ml-2 text-xs text-muted">by {e.actor.name ?? e.actor.email}</span>}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'border-t border-border pt-1 font-semibold' : 'text-muted'}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatNaira(value)}</dd>
    </div>
  );
}
