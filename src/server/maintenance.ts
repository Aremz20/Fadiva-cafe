import 'server-only';
import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { expireOrder, findOverdueOrders } from './order-lifecycle';
import { confirmPaymentByReference, errorText, reconcilePendingPayments } from './payments/service';
import type { PaymentProviderKind } from './payments/types';
import { rateLimit } from './rate-limit';

/** Give up waiting for a provider's answer and release the stock after this long. */
const EXPIRE_ANYWAY_MS = 6 * 3600_000;

/**
 * Expire overdue unpaid orders. When a payment was started, the provider is
 * asked first, so nobody's order is expired while their money is in flight.
 */
export async function expireOverdueOrders(now = new Date()): Promise<{ expired: number; paid: number; waiting: number }> {
  const summary = { expired: 0, paid: 0, waiting: 0 };
  for (const order of await findOverdueOrders(now)) {
    let unsure = false;
    let paid = false;
    for (const t of order.transactions) {
      if (t.provider === 'MANUAL') continue;
      try {
        const { outcome } = await confirmPaymentByReference(t.provider as PaymentProviderKind, t.providerReference);
        if (outcome === 'paid' || outcome === 'already_paid') paid = true;
      } catch (err) {
        unsure = true;
        console.error('[maintenance] could not check', t.providerReference, errorText(err));
      }
    }
    if (paid) {
      summary.paid++;
    } else if (unsure && now.getTime() - order.expiresAt!.getTime() < EXPIRE_ANYWAY_MS) {
      summary.waiting++;
    } else if (await expireOrder(order.id, now)) {
      summary.expired++;
    }
  }
  return summary;
}

export async function runMaintenance() {
  const payments = await reconcilePendingPayments();
  const orders = await expireOverdueOrders();
  const now = Date.now();
  const [buckets, notifications, webhooks] = await Promise.all([
    prisma.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date(now) } } }),
    prisma.notificationLog.deleteMany({ where: { createdAt: { lt: new Date(now - 180 * 86_400_000) } } }),
    prisma.paymentWebhookEvent.count({ where: { processedAt: null, receivedAt: { lt: new Date(now - 3600_000) } } }),
  ]);
  return {
    payments,
    orders,
    cleaned: { rateLimitBuckets: buckets.count, notificationLogs: notifications.count },
    stuckWebhooks: webhooks,
  };
}

/**
 * Safety net for when the scheduled job is late or missing: ordinary traffic
 * triggers the same work after the response is sent, at most every 2 minutes.
 */
export function maintainInBackground(): void {
  after(async () => {
    try {
      if ((await rateLimit('maintenance:background', 1, 2 * 60_000)).ok) await runMaintenance();
    } catch (err) {
      console.error('[maintenance] background run failed', errorText(err));
    }
  });
}
