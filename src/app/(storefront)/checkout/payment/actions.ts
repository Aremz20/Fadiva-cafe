'use server';

import { headers } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { initiatePaymentForOrder } from '@/server/payments/service';
import type { PaymentProviderKind } from '@/server/payments/types';

export type StartPaymentResult =
  | { ok: true; checkoutUrl: string }
  | { ok: false; error: string };

export async function startPayment(
  orderNumber: string,
  provider: PaymentProviderKind,
): Promise<StartPaymentResult> {
  const h = await headers();
  if (!rateLimit(`pay:${clientIp(h)}`, 20, 5 * 60_000).ok) {
    return { ok: false, error: 'Too many attempts, please wait a moment.' };
  }

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: { id: true, status: true },
  });
  if (!order) return { ok: false, error: 'Order not found.' };
  if (order.status !== 'PENDING_PAYMENT') {
    return { ok: false, error: 'This order has already been paid or cancelled.' };
  }

  try {
    const { checkoutUrl } = await initiatePaymentForOrder(order.id, provider);
    return { ok: true, checkoutUrl };
  } catch (err) {
    console.error('[payment] startPayment failed', err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not start payment. Please try again.',
    };
  }
}
