'use server';

import { revalidatePath } from 'next/cache';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { done, failed, text, type ActionState } from '@/lib/action-state';
import { requireAdmin, requireStaff } from '@/lib/auth-helpers';
import { formatNaira, nairaToKobo } from '@/lib/money';
import { ORDER_STATUS_LABEL } from '@/lib/order-status';
import { prisma } from '@/lib/prisma';
import { orderForAction } from '@/server/admin/orders';
import {
  notifyOrderPaid,
  notifyOrderStatus,
  notifyWhatsappOrderConfirmed,
} from '@/server/notifications';
import { TransitionError, transitionOrder } from '@/server/order-lifecycle';
import { confirmWhatsappOrder } from '@/server/orders';
import { confirmPaymentByReference, errorText, recordManualPayment } from '@/server/payments/service';
import { OutOfStockError } from '@/server/stock';

const NOT_YOURS = failed('This order includes items outside your sections. Ask an administrator to update it.');
const money = z.coerce.number().min(0).max(100_000_000).transform(nairaToKobo);

function refresh(orderNumber: string) {
  revalidatePath(`/admin/orders/${orderNumber}`);
  revalidatePath('/admin/orders');
  revalidatePath('/admin/payments');
  revalidatePath('/admin');
}

/** Errors written for staff are shown; anything else is logged and kept vague. */
function explain(err: unknown): ActionState {
  if (err instanceof TransitionError || err instanceof OutOfStockError) return failed(err.message);
  console.error('[admin] order action failed', err);
  return failed('Something went wrong and nothing was changed. Please try again.');
}

export async function updateOrderStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const status = z.enum(OrderStatus).safeParse(formData.get('status'));
  const order = await orderForAction(user, text(formData, 'orderId', 64));
  if (!order) return NOT_YOURS;
  if (!status.success) return failed('Choose a status.');

  try {
    const { changed } = await transitionOrder({
      orderId: order.id,
      to: status.data,
      actorId: user.id,
      note: text(formData, 'note') || null,
    });
    if (changed) await notifyOrderStatus(order.id, status.data);
  } catch (err) {
    return explain(err);
  }
  refresh(order.orderNumber);
  return done(`Order is now ${ORDER_STATUS_LABEL[status.data].toLowerCase()}.`);
}

export async function confirmWhatsapp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const order = await orderForAction(user, text(formData, 'orderId', 64));
  if (!order) return NOT_YOURS;

  // Never let a forgotten fee through as free delivery. Typing 0 is a decision; blank is not.
  if (order.fulfillmentType === 'DELIVERY' && !text(formData, 'deliveryFeeNaira', 20)) {
    return failed('Enter the delivery fee for this address. Type 0 if delivery is free.');
  }
  const deliveryFee = money.safeParse(formData.get('deliveryFeeNaira') || 0);
  const discount = money.safeParse(formData.get('discountNaira') || 0);
  if (!deliveryFee.success || !discount.success) return failed('Enter the delivery fee and discount as amounts in naira.');

  const quantities: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('qty:')) quantities[key.slice(4)] = value === '' ? Number.NaN : Number(value);
  }

  let totalKobo: number;
  try {
    ({ totalKobo } = await confirmWhatsappOrder(
      {
        orderId: order.id,
        quantities,
        deliveryFeeKobo: deliveryFee.data,
        discountKobo: discount.data,
        note: text(formData, 'note') || null,
      },
      user.id,
    ));
  } catch (err) {
    return explain(err);
  }
  await notifyWhatsappOrderConfirmed(order.id);
  refresh(order.orderNumber);
  return done(`Confirmed at ${formatNaira(totalKobo)}. Send the customer their payment link.`);
}

/** Ask the provider again about one payment ("Re-check payment"). */
export async function recheckPayment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const transaction = await prisma.paymentTransaction.findUnique({
    where: { id: text(formData, 'transactionId', 64) },
    select: { provider: true, providerReference: true, orderId: true },
  });
  if (!transaction || transaction.provider === 'MANUAL') return failed('That payment cannot be re-checked.');
  const order = await orderForAction(user, transaction.orderId);
  if (!order) return NOT_YOURS;

  try {
    const { outcome } = await confirmPaymentByReference(transaction.provider, transaction.providerReference);
    refresh(order.orderNumber);
    switch (outcome) {
      case 'paid':
        return done('Payment confirmed. The order is now paid.');
      case 'already_paid':
        return done('This payment is already credited to the order.');
      case 'pending':
        return failed('The provider still shows this payment as pending.');
      case 'amount_mismatch':
        return failed('The amount paid does not match the order. Check the provider dashboard.');
      case 'refund_due':
        return failed('This payment was not needed. A refund is due.');
      case 'reversed':
        return failed('The provider shows this payment as reversed.');
      case 'not_found':
        return failed('This payment was made in a different payment mode (sandbox or live).');
      default:
        return failed('The provider says this payment did not go through.');
    }
  } catch (err) {
    console.error('[admin] recheck failed', errorText(err));
    return failed('The payment provider did not answer. Please try again in a minute.');
  }
}

export async function recordTransfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const amount = money.safeParse(formData.get('amountNaira'));
  const bankReference = text(formData, 'bankReference', 80);
  if (!amount.success) return failed('Enter the amount received.');
  if (bankReference.length < 4) return failed('Enter the bank transfer reference.');
  if (formData.get('seen') == null) return failed('Tick the box to confirm the money is in the Fadiva account.');

  try {
    const { orderNumber } = await recordManualPayment(
      {
        orderId: text(formData, 'orderId', 64),
        amountKobo: amount.data,
        bankReference,
        note: text(formData, 'note') || null,
      },
      admin.id,
    );
    refresh(orderNumber);
  } catch (err) {
    return explain(err);
  }
  return done('Bank transfer recorded. The order is now paid.');
}

/**
 * Track a refund. The money itself moves in the OPay or Moniepoint dashboard
 * (or the bank app); this keeps the records and reports honest.
 */
export async function updateRefund(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const step = z.enum(['request', 'complete', 'withdraw']).safeParse(formData.get('step'));
  if (!step.success) return failed('Unknown refund step.');
  const id = text(formData, 'transactionId', 64);
  const reference = text(formData, 'refundReference', 80);
  const amount = money.safeParse(formData.get('amountNaira') || 0);

  const t = await prisma.paymentTransaction.findUnique({
    where: { id },
    include: { order: { select: { orderNumber: true, status: true } } },
  });
  if (!t) return failed('Payment not found.');

  const move = async (from: typeof t.status[], data: Parameters<typeof prisma.paymentTransaction.updateMany>[0]['data']) => {
    const { count } = await prisma.paymentTransaction.updateMany({ where: { id, status: { in: from } }, data });
    if (count === 0) return false;
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: `payment.refund_${step.data}`,
        entity: 'PaymentTransaction',
        entityId: id,
        meta: { reference: reference || null, amountKobo: amount.success ? amount.data : null },
      },
    });
    refresh(t.order.orderNumber);
    return true;
  };
  const stale = failed('This payment has changed since you opened the page. Refresh and check it.');

  switch (step.data) {
    case 'request':
      return (await move(['PAID', 'AMOUNT_MISMATCH'], { status: 'REFUND_REQUESTED' })) ? done('Refund marked as due.') : stale;
    case 'withdraw':
      if (!t.creditedAt || t.order.status === 'CANCELLED') return failed('This refund is owed to the customer, so it stays open.');
      return (await move(['REFUND_REQUESTED'], { status: 'PAID' })) ? done('Refund request withdrawn.') : stale;
    case 'complete': {
      const paid = t.amountPaidKobo ?? t.amountKobo;
      if (reference.length < 3) return failed('Enter the refund reference from the provider or bank.');
      if (!amount.success || amount.data <= 0 || amount.data > paid) {
        return failed(`Enter the amount refunded, up to ${formatNaira(paid)}.`);
      }
      const ok = await move(['PAID', 'REFUND_REQUESTED', 'AMOUNT_MISMATCH'], {
        status: 'REFUNDED',
        refundedAmountKobo: amount.data,
        refundReference: reference,
        refundedAt: new Date(),
        recordedById: admin.id,
      });
      return ok ? done(`Refund of ${formatNaira(amount.data)} recorded.`) : stale;
    }
  }
}

/** Clear the "needs attention" banner once someone has dealt with it. */
export async function resolveAttention(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const order = await orderForAction(user, text(formData, 'orderId', 64));
  if (!order) return NOT_YOURS;
  const before = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { attentionReason: true } });
  await prisma.$transaction([
    prisma.order.update({ where: { id: order.id }, data: { attentionReason: null } }),
    prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'order.attention_resolved',
        entity: 'Order',
        entityId: order.id,
        meta: { reason: before.attentionReason },
      },
    }),
  ]);
  refresh(order.orderNumber);
  return done('Marked as handled.');
}

/** Send the customer their latest message again, e.g. after an email failure. */
export async function resendNotification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireStaff();
  const order = await orderForAction(user, text(formData, 'orderId', 64));
  if (!order) return NOT_YOURS;
  const { status, paidAt, confirmedAt } = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });

  const startedAt = new Date();
  if (status === 'RECEIVED' || (status === 'READY' && paidAt)) await notifyOrderPaid(order.id);
  else if (status === 'PENDING_PAYMENT' && confirmedAt) await notifyWhatsappOrderConfirmed(order.id);
  else await notifyOrderStatus(order.id, status);

  const sent = await prisma.notificationLog.findMany({
    where: { orderId: order.id, createdAt: { gte: startedAt }, kind: { startsWith: 'order.' } },
    select: { status: true, error: true },
  });
  refresh(order.orderNumber);
  if (sent.length === 0) return failed('There is no customer message for this status.');
  const problem = sent.find((s) => s.status !== 'SENT');
  return problem ? failed(`Not delivered: ${problem.error ?? 'unknown reason'}`) : done('Message sent again.');
}
