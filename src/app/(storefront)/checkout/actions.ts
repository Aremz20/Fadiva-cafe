'use server';

import { cartItemsSchema, checkoutSchema } from '@/lib/checkout-schema';
import { priceItems, type RejectedLine } from '@/server/cart-pricing';
import { sectionSlug } from '@/server/catalog';
import { maintainInBackground } from '@/server/maintenance';
import { notifyWhatsappOrderPlaced } from '@/server/notifications';
import { CheckoutError, createPendingOrder } from '@/server/orders';
import { configuredProviders } from '@/server/payments/registry';
import { limits } from '@/server/rate-limit';
import { getSettings } from '@/server/settings';
import { whatsappAvailable } from '@/server/whatsapp';
import type { CartLine } from '@/lib/cart-store';

export type PlaceOrderResult =
  | { ok: true; orderPath: string }
  | { ok: false; error: string; field?: string; code?: 'cart_changed' | 'price_changed' };

/**
 * Creates an unpaid order from the cart, for online payment or for WhatsApp.
 * Everything is re-priced server-side (see createPendingOrder).
 */
export async function placeOrder(payload: unknown): Promise<PlaceOrderResult> {
  if (!(await limits.checkout()).ok) {
    return { ok: false, error: 'Too many checkout attempts. Please wait a few minutes and try again.' };
  }

  const parsed = checkoutSchema.safeParse(payload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first?.message ?? 'Please check the form and try again.',
      field: first?.path.map(String).join('.'),
    };
  }
  const input = parsed.data;

  try {
    if (input.method === 'WHATSAPP' && !whatsappAvailable(await getSettings())) {
      return { ok: false, error: 'Ordering on WhatsApp is not available right now. Please pay online instead.' };
    }
    if (input.method === 'ONLINE' && configuredProviders().length === 0) {
      return { ok: false, error: 'Online payment is not available right now. Please try again later.' };
    }

    const order = await createPendingOrder(input);
    maintainInBackground();
    if (input.method === 'WHATSAPP') {
      await notifyWhatsappOrderPlaced(order.id);
      return { ok: true, orderPath: `/order/${order.accessToken}?send=1` };
    }
    return { ok: true, orderPath: `/checkout/payment/${order.accessToken}` };
  } catch (err) {
    if (err instanceof CheckoutError) {
      return { ok: false, error: err.message, field: err.field, code: err.code };
    }
    console.error('[checkout] placeOrder failed', err);
    return { ok: false, error: 'Something went wrong placing your order. Please try again.' };
  }
}

export type RefreshedLine =
  | { ok: true; line: Omit<CartLine, 'key'> }
  | { ok: false; reason: RejectedLine['reason']; message: string; available?: number };

/**
 * The cart lives in the browser and can be days old. This returns each line as
 * the shop would sell it now, in the same order it was sent.
 */
export async function refreshCart(payload: unknown): Promise<RefreshedLine[] | null> {
  const parsed = cartItemsSchema.safeParse(payload);
  if (!parsed.success || parsed.data.length === 0) return null;
  if (!(await limits.cartQuote()).ok) return null;

  try {
    return (await priceItems(parsed.data)).map((line): RefreshedLine => {
      if (!line.ok) return { ok: false, reason: line.reason, message: line.message, available: line.available };
      return {
        ok: true,
        line: {
          productId: line.product.id,
          slug: line.product.slug,
          section: sectionSlug(line.section),
          name: line.product.name,
          imageUrl: line.product.imageUrl,
          unitPriceKobo: line.product.priceKobo,
          optionsTotalKobo: line.optionsTotalKobo,
          selectedOptions: line.selectedOptions,
          quantity: line.quantity,
          maxQuantity: line.available ?? undefined,
        },
      };
    });
  } catch (err) {
    console.error('[cart] refresh failed', err);
    return null; // the cart still works; checkout re-checks everything anyway
  }
}
