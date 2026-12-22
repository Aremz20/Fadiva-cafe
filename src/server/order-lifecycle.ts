import 'server-only';
import type { OrderStatus, PaymentProviderKind, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  canTransition,
  isUnpaidOpen,
  ONLINE_ORDER_MAX_MINUTES,
  PAYMENT_WINDOW_MINUTES,
  UNPAID_OPEN_STATUSES,
} from '@/lib/order-status';
import { deductStock, releaseStock, restock } from './stock';

/**
 * Every order status change goes through this file. Each one locks the order
 * row first, so a payment, a cancellation and the expiry sweep arriving at the
 * same moment are applied one after another instead of over each other.
 */
type Tx = Prisma.TransactionClient;

export class TransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransitionError';
  }
}

export async function lockOrder(tx: Tx, orderId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
  return tx.order.findUniqueOrThrow({ where: { id: orderId } });
}

export async function flagAttention(tx: Tx, orderId: string, reason: string): Promise<void> {
  const { attentionReason } = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { attentionReason: true },
  });
  if (attentionReason?.includes(reason)) return;
  await tx.order.update({
    where: { id: orderId },
    data: { attentionReason: attentionReason ? `${attentionReason} ${reason}` : reason },
  });
}

export type ApplyPaidResult = 'applied' | 'already_applied' | 'duplicate' | 'refund_due';

/**
 * Credit a payment that has ALREADY been verified. The only code path that can
 * move an order to RECEIVED.
 *
 *  - unpaid order            → RECEIVED, stock taken
 *  - expired order           → RECEIVED (the customer paid late but did pay)
 *  - already paid            → second charge: keep the money visible, flag a refund
 *  - cancelled order         → stays cancelled, flag a refund
 */
export async function applyVerifiedPayment(
  tx: Tx,
  input: { orderId: string; transactionId: string; provider: PaymentProviderKind; actorId?: string | null },
): Promise<ApplyPaidResult> {
  const order = await lockOrder(tx, input.orderId);

  // The webhook and the customer's return page often land together. Whoever
  // gets the lock second must see that this very payment is already credited.
  const current = await tx.paymentTransaction.findUniqueOrThrow({
    where: { id: input.transactionId },
    select: { status: true },
  });
  if (['PAID', 'REFUND_REQUESTED', 'REFUNDED'].includes(current.status)) return 'already_applied';

  if (order.paidAt && order.status !== 'CANCELLED') {
    await tx.paymentTransaction.update({ where: { id: input.transactionId }, data: { status: 'REFUND_REQUESTED' } });
    await flagAttention(tx, order.id, 'Customer was charged twice. Refund the extra payment.');
    return 'duplicate';
  }
  if (order.status === 'CANCELLED') {
    await tx.paymentTransaction.update({ where: { id: input.transactionId }, data: { status: 'REFUND_REQUESTED' } });
    await flagAttention(tx, order.id, 'Payment arrived after the order was cancelled. Refund the customer.');
    return 'refund_due';
  }

  const late = order.status === 'EXPIRED';
  await tx.order.update({
    where: { id: order.id },
    data: { status: 'RECEIVED', paidAt: new Date(), paymentMethod: input.provider, expiresAt: null },
  });
  await tx.paymentTransaction.update({
    where: { id: input.transactionId },
    data: { status: 'PAID', creditedAt: new Date() },
  });
  await tx.orderStatusEvent.create({
    data: {
      orderId: order.id,
      status: 'RECEIVED',
      actorId: input.actorId ?? null,
      note: late ? 'Payment confirmed after the order had expired' : 'Payment confirmed',
    },
  });

  const shortages = await deductStock(tx, order.id);
  if (shortages.length > 0) {
    await flagAttention(
      tx,
      order.id,
      `Paid, but stock is short: ${shortages.map((s) => `${s.name} (need ${s.wanted}, have ${s.available})`).join('; ')}.`,
    );
  }
  await tx.auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: 'payment.confirmed',
      entity: 'Order',
      entityId: order.id,
      meta: { provider: input.provider, transactionId: input.transactionId, late },
    },
  });
  return 'applied';
}

/** Staff moves an order along, or cancels it. */
export async function transitionOrder(input: {
  orderId: string;
  to: OrderStatus;
  actorId: string;
  note?: string | null;
}): Promise<{ changed: boolean; from: OrderStatus }> {
  return prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, input.orderId);
    if (order.status === input.to) return { changed: false, from: order.status };
    if (!canTransition(order.status, input.to, order.fulfillmentType)) {
      throw new TransitionError(
        `This order is ${order.status.replace(/_/g, ' ').toLowerCase()}, so it can't be moved to ${input.to
          .replace(/_/g, ' ')
          .toLowerCase()}. Refresh to see the latest status.`,
      );
    }

    await tx.order.update({
      where: { id: order.id },
      data: { status: input.to, ...(input.to === 'CANCELLED' ? { expiresAt: null } : {}) },
    });
    await tx.orderStatusEvent.create({
      data: { orderId: order.id, status: input.to, note: input.note ?? null, actorId: input.actorId },
    });
    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: 'order.status_changed',
        entity: 'Order',
        entityId: order.id,
        meta: { from: order.status, to: input.to },
      },
    });

    if (input.to === 'CANCELLED') {
      await releaseStock(tx, order.id);
      await restock(tx, order.id, input.actorId);
      // The money is still with us: say so instead of leaving it "paid".
      const refunds = await tx.paymentTransaction.updateMany({
        where: { orderId: order.id, status: 'PAID' },
        data: { status: 'REFUND_REQUESTED' },
      });
      if (refunds.count > 0) await flagAttention(tx, order.id, 'Cancelled after payment. Refund the customer.');
    }
    return { changed: true, from: order.status };
  });
}

/** Keep an order alive while the customer is on the provider's page, within a hard cap. */
export function paymentWindowExpiry(order: { placedAt: Date; confirmedAt: Date | null; expiresAt: Date | null }, now = new Date()): Date {
  const wanted = new Date(now.getTime() + PAYMENT_WINDOW_MINUTES * 60_000);
  const current = order.expiresAt ?? wanted;
  if (order.confirmedAt) return current > wanted ? current : wanted; // attendant-confirmed: already generous
  const cap = new Date(order.placedAt.getTime() + ONLINE_ORDER_MAX_MINUTES * 60_000);
  const next = current > wanted ? current : wanted;
  return next > cap ? cap : next;
}

/** Expire one order if it is still unpaid and overdue. Returns true when it did. */
export async function expireOrder(orderId: string, now = new Date()): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!isUnpaidOpen(order.status) || !order.expiresAt || order.expiresAt > now) return false;
    await tx.order.update({ where: { id: order.id }, data: { status: 'EXPIRED' } });
    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        status: 'EXPIRED',
        note:
          order.status === 'PENDING_CONFIRMATION'
            ? 'Not confirmed in time'
            : 'Payment not received in time; stock released',
      },
    });
    await tx.paymentTransaction.updateMany({
      where: { orderId: order.id, status: { in: ['INITIATED', 'PENDING'] } },
      data: { status: 'ABANDONED' },
    });
    await releaseStock(tx, order.id);
    return true;
  });
}

/** Overdue unpaid orders, oldest first. */
export async function findOverdueOrders(now = new Date(), take = 50) {
  return prisma.order.findMany({
    where: { status: { in: [...UNPAID_OPEN_STATUSES] }, expiresAt: { lte: now } },
    orderBy: { expiresAt: 'asc' },
    take,
    select: {
      id: true,
      expiresAt: true,
      transactions: {
        where: { status: { in: ['INITIATED', 'PENDING'] } },
        select: { provider: true, providerReference: true },
      },
    },
  });
}
