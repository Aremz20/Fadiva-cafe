import 'server-only';
import { env } from '@/env';
import { deliveryFeePending } from '@/lib/delivery-fee';
import { whatsappLink, whatsappOrderMessage } from '@/lib/whatsapp';
import type { EffectiveSettings } from '@/server/settings';

/** WhatsApp checkout needs the owner's number and must not be paused in Settings. */
export function whatsappAvailable(settings: Pick<EffectiveSettings, 'whatsappCheckoutEnabled'>): boolean {
  return Boolean(env.WHATSAPP_ORDER_NUMBER) && settings.whatsappCheckoutEnabled;
}

export function whatsappLinkForOrder(order: {
  orderNumber: string;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
  status: string;
  deliveryFeeKobo: number;
  totalKobo: number;
  items: { quantity: number; nameSnapshot: string; lineTotalKobo: number; selectedOptions: unknown }[];
}): string | null {
  if (!env.WHATSAPP_ORDER_NUMBER) return null;
  return whatsappLink(
    env.WHATSAPP_ORDER_NUMBER,
    whatsappOrderMessage({
      orderNumber: order.orderNumber,
      fulfillmentType: order.fulfillmentType,
      totalKobo: order.totalKobo,
      deliveryFeePending: deliveryFeePending(order),
      items: order.items.map((i) => ({
        quantity: i.quantity,
        name: i.nameSnapshot,
        lineTotalKobo: i.lineTotalKobo,
        options: Array.isArray(i.selectedOptions)
          ? (i.selectedOptions as { valueLabel?: string }[]).map((o) => o.valueLabel ?? '').filter(Boolean)
          : [],
      })),
    }),
  );
}

/** General enquiries link, optionally with the first message already typed. */
export function whatsappContactLink(message?: string): string | null {
  if (!env.WHATSAPP_ORDER_NUMBER) return null;
  return message ? whatsappLink(env.WHATSAPP_ORDER_NUMBER, message) : `https://wa.me/${env.WHATSAPP_ORDER_NUMBER}`;
}
