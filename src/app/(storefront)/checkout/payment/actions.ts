'use server';

import { z } from 'zod';
import { ACCESS_TOKEN_PATTERN } from '@/lib/ids';
import { prisma } from '@/lib/prisma';
import { initiatePaymentForOrder, PaymentUserError } from '@/server/payments/service';
import { limits } from '@/server/rate-limit';

export type StartPaymentResult = { ok: true; url: string } | { ok: false; error: string };

const schema = z.object({
  token: z.string().regex(ACCESS_TOKEN_PATTERN),
  provider: z.enum(['OPAY', 'MONNIFY']),
});

/** Needs the order's private token, so nobody can start payments on someone else's order. */
export async function startPayment(token: string, provider: string): Promise<StartPaymentResult> {
  const parsed = schema.safeParse({ token, provider });
  if (!parsed.success) return { ok: false, error: 'Order not found.' };

  const order = await prisma.order.findUnique({
    where: { accessToken: parsed.data.token },
    select: { id: true },
  });
  if (!order) return { ok: false, error: 'Order not found.' };
  if (!(await limits.payment(order.id)).ok) {
    return { ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' };
  }

  try {
    const result = await initiatePaymentForOrder(order.id, parsed.data.provider);
    return { ok: true, url: result.outcome === 'redirect' ? result.checkoutUrl : `/order/${parsed.data.token}` };
  } catch (err) {
    if (err instanceof PaymentUserError) return { ok: false, error: err.message };
    // Provider messages can name keys, accounts or internals: log, don't show.
    console.error('[payment] startPayment failed', err);
    return {
      ok: false,
      error: 'We could not reach the payment provider. You have not been charged. Try again, or choose another method.',
    };
  }
}
