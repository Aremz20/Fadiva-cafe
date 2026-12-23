import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, CopyLink, SubmitButton } from '@/components/admin/action-form';
import { fieldClass, PageHeader, Panel, PROVIDER_LABEL, sentence, StatusPill, Table, Td, Th } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth-helpers';
import { bankDetails } from '@/lib/bank-details';
import { formatBusiness } from '@/lib/business-time';
import { cn } from '@/lib/cn';
import { deliveryFeePending } from '@/lib/delivery-fee';
import { formatNaira } from '@/lib/money';
import { nextStatuses, ORDER_STATUS_LABEL } from '@/lib/order-status';
import { toInternationalDigits } from '@/lib/phone';
import { SECTION_META } from '@/lib/sections';
import { whatsappLink } from '@/lib/whatsapp';
import { getOrderDetail, type AdminOrder } from '@/server/admin/orders';
import { sectionSlug } from '@/server/catalog';
import { orderUrl } from '@/server/notifications';
import { configuredProviders } from '@/server/payments/registry';
import { getSettings } from '@/server/settings';
import {
  confirmWhatsapp,
  recheckPayment,
  recordTransfer,
  resendNotification,
  resolveAttention,
  updateOrderStatus,
  updateRefund,
} from '../actions';

export const dynamic = 'force-dynamic';

const optionsOf = (value: unknown) =>
  Array.isArray(value) ? (value as { valueLabel: string }[]).map((o) => o.valueLabel).join(', ') : '';

export default async function AdminOrderDetailPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  const user = await requireStaff(`/admin/orders/${encodeURIComponent(orderNumber)}`);
  const order = await getOrderDetail(user, orderNumber);
  if (!order) notFound();

  const isAdmin = user.role === 'ADMIN';
  const settings = await getSettings();
  const actions = order.canAct ? nextStatuses(order.status, order.fulfillmentType) : [];
  const forward = actions.filter((s) => s !== 'CANCELLED');
  const toConfirm = order.status === 'PENDING_CONFIRMATION';
  const confirmedUnpaid = order.channel === 'WHATSAPP' && order.status === 'PENDING_PAYMENT' && order.confirmedAt != null;
  const phone = order.guestPhone ?? order.deliveryPhone;
  const digits = toInternationalDigits(phone);

  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title={order.orderNumber}
        description={`${order.channel === 'WHATSAPP' ? 'WhatsApp' : 'Online'} order, placed ${formatBusiness(order.placedAt, 'd MMM yyyy, HH:mm')}`}
        actions={<Link href="/admin/orders" className="inline-flex min-h-10 items-center text-sm text-accent hover:underline">All orders</Link>}
      />

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <StatusPill status={order.status} />
        {order.paidAt && <span className="text-muted">Paid {formatBusiness(order.paidAt, 'd MMM, HH:mm')}</span>}
        {order.expiresAt && !order.paidAt && order.status !== 'EXPIRED' && (
          <span className="text-muted">Expires {formatBusiness(order.expiresAt, 'd MMM, HH:mm')}</span>
        )}
      </div>

      {order.attentionReason && (
        <div className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm">
          <p className="font-medium">Needs attention</p>
          <p className="mt-1">{order.attentionReason}</p>
          <ActionForm action={resolveAttention} className="mt-3">
            <input type="hidden" name="orderId" value={order.id} />
            <SubmitButton tone="outline">Mark as handled</SubmitButton>
          </ActionForm>
        </div>
      )}

      {!order.canAct && (
        <p className="rounded-lg border border-border bg-surface p-4 text-sm">
          This order also has items from {order.hiddenSections.map((s) => SECTION_META[sectionSlug(s)].label).join(' and ')}. You
          can see your items here. An administrator, or someone who covers every section in it, moves the order along.
        </p>
      )}

      {toConfirm && order.canAct && <ConfirmPanel order={order} />}

      {order.status === 'EXPIRED' && order.channel === 'WHATSAPP' && order.confirmedAt && isAdmin && settings.manualPaymentsEnabled && (
        <Panel title="Did the customer pay before this expired?">
          <TransferForm order={order} />
        </Panel>
      )}

      {confirmedUnpaid && order.canAct && (
        <Panel title="Waiting for the customer to pay">
          <p className="text-sm">
            Final amount <strong>{formatNaira(order.totalKobo)}</strong>. {configuredProviders().length > 0
              ? 'Online payments mark the order as paid by themselves.'
              : bankDetails(settings)
                ? 'The payment link shows the customer your bank details. An administrator records the transfer once the money arrives.'
                : 'Online payment is not connected, and no bank details are set in Settings, so the customer cannot pay from the link yet.'}
          </p>
          <CopyLink link={orderUrl(order.accessToken)} label="Copy payment link" />
          {digits && (
            <a
              href={whatsappLink(
                digits,
                `Hello ${order.customerName}, your Fadiva order ${order.orderNumber} is confirmed. The final amount is ${formatNaira(order.totalKobo)}. Pay securely here: ${orderUrl(order.accessToken)}`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-10 items-center rounded-md bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90"
            >
              Send it on WhatsApp
            </a>
          )}
          {isAdmin && settings.manualPaymentsEnabled && <TransferForm order={order} />}
        </Panel>
      )}

      {actions.length > 0 && (
        <Panel title={forward.length > 0 ? 'Next step' : 'Change status'}>
          <div className="flex flex-wrap items-start gap-3">
            {forward.map((s) => (
              <ActionForm key={s} action={updateOrderStatus}>
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="status" value={s} />
                <SubmitButton>Mark as {s === 'READY' ? 'packed' : ORDER_STATUS_LABEL[s].toLowerCase()}</SubmitButton>
              </ActionForm>
            ))}
            <ActionForm
              action={updateOrderStatus}
              confirm={
                order.paidAt
                  ? 'Cancel this paid order? Its stock goes back on the shelf and a refund is marked as due.'
                  : 'Cancel this order? The customer will be told.'
              }
            >
              <input type="hidden" name="orderId" value={order.id} />
              <input type="hidden" name="status" value="CANCELLED" />
              <SubmitButton tone="danger">Cancel order</SubmitButton>
            </ActionForm>
          </div>
        </Panel>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel title="Customer" className="text-sm">
          <p>{order.customerName}</p>
          {phone && (
            <p>
              <a href={`tel:${digits ? `+${digits}` : phone}`} className="text-accent hover:underline">{phone}</a>
            </p>
          )}
          <p className="break-all text-muted">{order.guestEmail}</p>
          {order.customerNote && <p className="mt-3 whitespace-pre-wrap rounded-md bg-surface-3 p-3">{order.customerNote}</p>}
        </Panel>
        <Panel title={order.fulfillmentType === 'DELIVERY' ? 'Deliver to' : 'Pickup'} className="text-sm">
          {order.fulfillmentType === 'DELIVERY' ? (
            <>
              <p>{[order.deliveryLine1, order.deliveryLine2].filter(Boolean).join(', ')}</p>
              <p>{[order.deliveryArea, order.deliveryCity].filter(Boolean).join(', ')}</p>
              {order.deliveryLandmark && <p className="text-muted">Near {order.deliveryLandmark}</p>}
            </>
          ) : (
            <>
              {order.pickupSlot && <p className="font-medium">{formatBusiness(order.pickupSlot, 'EEE d MMM, h:mm a')}</p>}
              <p>{order.pickupLocation?.name}</p>
            </>
          )}
        </Panel>
      </div>

      {!toConfirm && (
        <div>
          <Table>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th>Section</Th>
                <Th className="text-right">Quantity</Th>
                <Th className="text-right">Each</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id}>
                  <Td>
                    <span className="font-medium">{item.nameSnapshot}</span>
                    {optionsOf(item.selectedOptions) && <span className="block text-muted">{optionsOf(item.selectedOptions)}</span>}
                  </Td>
                  <Td label="Section">{SECTION_META[sectionSlug(item.section)].label}</Td>
                  <Td label="Quantity" className="text-right tabular-nums">{item.quantity}</Td>
                  <Td label="Each" className="text-right tabular-nums">{formatNaira(item.unitPriceKobo + item.optionsTotalKobo)}</Td>
                  <Td label="Amount" className="text-right tabular-nums">{formatNaira(item.lineTotalKobo)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <dl className="ml-auto mt-3 max-w-xs space-y-1 px-1 text-sm">
            {order.canAct ? (
              <>
                <Row label="Items" value={order.subtotalKobo} />
                {order.packagingFeeKobo > 0 && <Row label="Packaging" value={order.packagingFeeKobo} />}
                {order.deliveryFeeKobo > 0 && <Row label="Delivery" value={order.deliveryFeeKobo} />}
                {order.discountKobo > 0 && <Row label="Discount" value={-order.discountKobo} />}
                <Row label="Total" value={order.totalKobo} bold />
              </>
            ) : (
              <Row label="Your items" value={order.items.reduce((n, i) => n + i.lineTotalKobo, 0)} bold />
            )}
          </dl>
        </div>
      )}

      {order.canAct && (
        <Panel title="Payments">
          {order.transactions.length === 0 ? (
            <p className="text-sm text-muted">No payment has been started.</p>
          ) : (
            <ul className="divide-y divide-border">
              {order.transactions.map((t) => (
                <li key={t.id} className="py-4 first:pt-0 last:pb-0">
                  <TransactionRow t={t} isAdmin={isAdmin} orderCancelled={order.status === 'CANCELLED'} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Panel title="History">
        <ol className="space-y-2 text-sm">
          {order.statusEvents.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="w-24 shrink-0 text-muted">{formatBusiness(e.createdAt, 'd MMM HH:mm')}</span>
              <StatusPill status={e.status} />
              {e.note && <span>{e.note}</span>}
              {e.actor && <span className="text-muted">{e.actor.name ?? e.actor.email}</span>}
            </li>
          ))}
        </ol>
      </Panel>

      {order.canAct && (
        <Panel title="Messages">
          {order.notifications.length === 0 ? (
            <p className="text-sm text-muted">Nothing has been sent.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {order.notifications.map((n) => (
                <li key={n.id} className="flex flex-wrap gap-x-3">
                  <span className="w-24 shrink-0 text-muted">{formatBusiness(n.createdAt, 'd MMM HH:mm')}</span>
                  <span className={cn(n.status === 'FAILED' && 'text-danger')}>
                    {n.channel === 'sms' ? 'SMS' : 'Email'} to {n.recipient}: {n.status === 'SENT' ? 'sent' : `not sent (${n.error ?? 'unknown reason'})`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!toConfirm && order.status !== 'EXPIRED' && (
            <ActionForm action={resendNotification} className="mt-3">
              <input type="hidden" name="orderId" value={order.id} />
              <SubmitButton tone="outline" pendingText="Sending…">Send the latest message again</SubmitButton>
            </ActionForm>
          )}
        </Panel>
      )}
    </div>
  );
}

function ConfirmPanel({ order }: { order: AdminOrder }) {
  const feePending = deliveryFeePending(order);
  return (
    <Panel title="Confirm this WhatsApp order">
      <p className="text-sm text-muted">
        Check each item is in stock and agree the total with the customer. Set a quantity to 0 to remove an item. Confirming
        sets the stock aside and lets the customer pay.
      </p>
      <ActionForm action={confirmWhatsapp} className="mt-4 space-y-4">
        <input type="hidden" name="orderId" value={order.id} />
        <ul className="divide-y divide-border rounded-md border border-border">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 p-3 text-sm">
              <span>
                <span className="font-medium">{item.nameSnapshot}</span>
                <span className="block text-muted">
                  {[optionsOf(item.selectedOptions), `${formatNaira(item.unitPriceKobo + item.optionsTotalKobo)} each`, SECTION_META[sectionSlug(item.section)].label]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <input
                name={`qty:${item.id}`}
                type="number"
                min={0}
                max={999}
                step={1}
                required
                defaultValue={item.quantity}
                aria-label={`Quantity of ${item.nameSnapshot}`}
                className={cn(fieldClass, 'w-20 text-right')}
              />
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-3">
          {order.fulfillmentType === 'DELIVERY' && (
            <label className="text-sm">
              Delivery fee (₦)
              <input name="deliveryFeeNaira" type="number" min={0} step="0.01" required defaultValue={feePending ? undefined : order.deliveryFeeKobo / 100} className={cn(fieldClass, 'mt-1 w-full')} />
              {feePending && <span className="mt-1 block text-xs text-muted">Check the price for this address first</span>}
            </label>
          )}
          <label className="text-sm">
            Discount (₦)
            <input name="discountNaira" type="number" min={0} step="0.01" defaultValue={0} className={cn(fieldClass, 'mt-1 w-full')} />
          </label>
          <label className="text-sm sm:col-span-1">
            Note (staff only)
            <input name="note" maxLength={300} className={cn(fieldClass, 'mt-1 w-full')} />
          </label>
        </div>
        <p className="text-sm">
          Customer&apos;s estimate: <strong>{formatNaira(order.totalKobo)}</strong>
          {order.packagingFeeKobo > 0 && <span className="text-muted">, including {formatNaira(order.packagingFeeKobo)} packaging</span>}
          {feePending && <span className="text-muted">, not including delivery</span>}. The
          final total is worked out when you confirm.
        </p>
        <SubmitButton pendingText="Confirming…">Confirm order</SubmitButton>
      </ActionForm>
    </Panel>
  );
}

function TransferForm({ order }: { order: AdminOrder }) {
  return (
    <details className="mt-4 rounded-md border border-border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Customer paid by bank transfer instead</summary>
      <ActionForm
        action={recordTransfer}
        className="mt-3 space-y-3"
        confirm={`Mark ${order.orderNumber} as paid? Only do this once the money shows in the Fadiva account.`}
      >
        <input type="hidden" name="orderId" value={order.id} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Amount received (₦)
            <input name="amountNaira" type="number" step="0.01" min={0} required className={cn(fieldClass, 'mt-1 w-full')} />
          </label>
          <label>
            Bank transfer reference
            <input name="bankReference" required maxLength={80} autoComplete="off" className={cn(fieldClass, 'mt-1 w-full')} />
          </label>
        </div>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="seen" className="mt-1 accent-accent" />
          I have seen this money in the Fadiva bank account. A screenshot from the customer is not enough.
        </label>
        <SubmitButton>Record transfer</SubmitButton>
      </ActionForm>
    </details>
  );
}

function TransactionRow({ t, isAdmin, orderCancelled }: { t: AdminOrder['transactions'][number]; isAdmin: boolean; orderCancelled: boolean }) {
  const canRecheck = t.provider !== 'MANUAL' && ['INITIATED', 'PENDING', 'FAILED', 'ABANDONED'].includes(t.status);
  const canRefund = isAdmin && ['PAID', 'REFUND_REQUESTED', 'AMOUNT_MISMATCH'].includes(t.status);
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          {PROVIDER_LABEL[t.provider]}
          {t.environment === 'SANDBOX' && <span className="ml-2 font-normal text-muted">test mode</span>}
        </span>
        <StatusPill status={t.status} />
      </div>
      <p>
        Asked for {formatNaira(t.amountKobo)}
        {t.amountPaidKobo != null && <>, received {formatNaira(t.amountPaidKobo)}</>}
        {t.refundedAmountKobo != null && <>, refunded {formatNaira(t.refundedAmountKobo)}{t.refundReference && ` (${t.refundReference})`}</>}
      </p>
      <p className="break-all text-xs text-muted">
        {t.providerReference}
        {t.providerTransactionId && ` · ${t.providerTransactionId}`} · {formatBusiness(t.createdAt, 'd MMM HH:mm')}
      </p>
      {t.note && <p className="text-muted">{sentence(t.note)}</p>}

      {canRecheck && (
        <ActionForm action={recheckPayment}>
          <input type="hidden" name="transactionId" value={t.id} />
          <SubmitButton tone="outline" pendingText="Checking…">Re-check with {PROVIDER_LABEL[t.provider]}</SubmitButton>
        </ActionForm>
      )}
      {canRefund && (
        <details className="rounded-md border border-border p-3">
          <summary className="cursor-pointer font-medium">Refund</summary>
          <p className="mt-2 text-muted">
            Send the money from {t.provider === 'MANUAL' ? 'the bank' : `the ${PROVIDER_LABEL[t.provider]} dashboard`} first. This page
            only records it.
          </p>
          <ActionForm action={updateRefund} className="mt-3 space-y-3" confirm="Record this refund as sent? This can't be undone.">
            <input type="hidden" name="transactionId" value={t.id} />
            <input type="hidden" name="step" value="complete" />
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Amount refunded (₦)
                <input name="amountNaira" type="number" step="0.01" min={0} defaultValue={(t.amountPaidKobo ?? t.amountKobo) / 100} className={cn(fieldClass, 'mt-1 w-full')} />
              </label>
              <label>
                Refund reference
                <input name="refundReference" maxLength={80} autoComplete="off" className={cn(fieldClass, 'mt-1 w-full')} />
              </label>
            </div>
            <SubmitButton>Record refund as sent</SubmitButton>
          </ActionForm>
          {t.status === 'PAID' && (
            <ActionForm action={updateRefund} className="mt-3">
              <input type="hidden" name="transactionId" value={t.id} />
              <input type="hidden" name="step" value="request" />
              <SubmitButton tone="outline">Mark refund as due</SubmitButton>
            </ActionForm>
          )}
          {t.status === 'REFUND_REQUESTED' && t.creditedAt && !orderCancelled && (
            <ActionForm action={updateRefund} className="mt-3">
              <input type="hidden" name="transactionId" value={t.id} />
              <input type="hidden" name="step" value="withdraw" />
              <SubmitButton tone="outline">Refund no longer needed</SubmitButton>
            </ActionForm>
          )}
        </details>
      )}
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
