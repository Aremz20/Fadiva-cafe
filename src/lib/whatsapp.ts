import { formatNaira } from './money';

/**
 * The message a customer sends to the attendant. It ends up in a web address
 * (browser history, WhatsApp's servers), so it carries what was ordered and
 * nothing about who ordered it: no name, phone, email, address or order link.
 * The attendant finds those in the dashboard by the order number.
 */
export interface WhatsappOrder {
  orderNumber: string;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
  totalKobo: number;
  /** The total has no delivery in it yet; the attendant will price it. */
  deliveryFeePending?: boolean;
  items: { quantity: number; name: string; options: string[]; lineTotalKobo: number }[];
}

const MAX_ITEM_LINES = 25;

export function whatsappOrderMessage(order: WhatsappOrder): string {
  const shown = order.items.slice(0, MAX_ITEM_LINES);
  const hidden = order.items.length - shown.length;
  return [
    `Hello Fadiva, I'd like to place order *${order.orderNumber}*.`,
    '',
    ...shown.map(
      (i) =>
        `• ${i.quantity} × ${i.name}${i.options.length ? ` (${i.options.join(', ')})` : ''}: ${formatNaira(i.lineTotalKobo, { decimals: false })}`,
    ),
    ...(hidden > 0 ? [`• and ${hidden} more (see the order)`] : []),
    '',
    order.fulfillmentType === 'DELIVERY' ? 'For delivery.' : 'For pickup.',
    `Estimated total: ${formatNaira(order.totalKobo, { decimals: false })}${order.deliveryFeePending ? ', plus delivery' : ''}`,
    '',
    order.deliveryFeePending
      ? "Please confirm what's available, the delivery fee and the final amount to pay."
      : "Please confirm what's available and the final amount to pay.",
  ].join('\n');
}

/** `number` is digits with country code, as validated in src/env.ts. */
export function whatsappLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
