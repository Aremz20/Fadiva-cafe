'use server';

import { headers } from 'next/headers';
import { checkoutSchema } from '@/lib/checkout-schema';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { CheckoutError, createPendingOrder } from '@/server/orders';

export interface PlaceOrderSuccess {
  ok: true;
  orderNumber: string;
  totalKobo: number;
}
export interface PlaceOrderFailure {
  ok: false;
  error: string;
  field?: string;
}
export type PlaceOrderResult = PlaceOrderSuccess | PlaceOrderFailure;

/**
 * Creates a PENDING_PAYMENT order from the client cart. Re-prices everything
 * server-side (see createPendingOrder). Rate-limited per IP.
 */
export async function placeOrder(payload: unknown): Promise<PlaceOrderResult> {
  const h = await headers();
  const ip = clientIp(h);
  const limit = rateLimit(`checkout:${ip}`, 12, 5 * 60_000);
  if (!limit.ok) {
    return { ok: false, error: 'Too many checkout attempts. Please wait a few minutes and try again.' };
  }

  const parsed = checkoutSchema.safeParse(payload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first?.message ?? 'Please check the form and try again.',
      field: first?.path.join('.'),
    };
  }

  try {
    // TODO(step 8): attach the authenticated customer via auth() session.
    const result = await createPendingOrder(parsed.data);
    return { ok: true, orderNumber: result.orderNumber, totalKobo: result.totalKobo };
  } catch (err) {
    if (err instanceof CheckoutError) {
      return { ok: false, error: err.message, field: err.field };
    }
    console.error('[checkout] placeOrder failed', err);
    return { ok: false, error: 'Something went wrong placing your order. Please try again.' };
  }
}
