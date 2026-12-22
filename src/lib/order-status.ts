/**
 * The order state machine. Pure, so the admin UI, server actions and tests all
 * share one definition of what may follow what.
 *
 *   WhatsApp: PENDING_CONFIRMATION ─ attendant confirms ─▶ PENDING_PAYMENT
 *   Online:                                               PENDING_PAYMENT
 *   PENDING_PAYMENT ─ verified payment only ─▶ RECEIVED ─▶ PREPARING ─▶ READY
 *     ─▶ OUT_FOR_DELIVERY | READY_FOR_PICKUP ─▶ COMPLETED
 *
 * Staff can never move an order into RECEIVED by hand: that status means "paid".
 */
export const ORDER_STATUSES = [
  'PENDING_CONFIRMATION',
  'PENDING_PAYMENT',
  'RECEIVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type OrderStatusName = (typeof ORDER_STATUSES)[number];
export type Fulfillment = 'DELIVERY' | 'PICKUP';

export const ORDER_STATUS_LABEL: Record<OrderStatusName, string> = {
  PENDING_CONFIRMATION: 'Awaiting confirmation',
  PENDING_PAYMENT: 'Awaiting payment',
  RECEIVED: 'Received',
  PREPARING: 'Preparing',
  READY: 'Ready',
  OUT_FOR_DELIVERY: 'Out for delivery',
  READY_FOR_PICKUP: 'Ready for pickup',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

/** Statuses that count as revenue: payment confirmed and not cancelled. */
export const PAID_STATUSES = [
  'RECEIVED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'COMPLETED',
] as const satisfies readonly OrderStatusName[];

/** Not paid yet, and will expire if nothing happens. */
export const UNPAID_OPEN_STATUSES = [
  'PENDING_CONFIRMATION',
  'PENDING_PAYMENT',
] as const satisfies readonly OrderStatusName[];

export function isPaidStatus(status: string): boolean {
  return (PAID_STATUSES as readonly string[]).includes(status);
}
export function isUnpaidOpen(status: string): boolean {
  return (UNPAID_OPEN_STATUSES as readonly string[]).includes(status);
}

/** Statuses a staff member may move an order to from `current`. */
export function nextStatuses(current: OrderStatusName, fulfillment: Fulfillment): OrderStatusName[] {
  switch (current) {
    case 'PENDING_CONFIRMATION':
    case 'PENDING_PAYMENT':
      return ['CANCELLED'];
    case 'RECEIVED':
      return ['PREPARING', 'CANCELLED'];
    case 'PREPARING':
      return ['READY', 'CANCELLED'];
    case 'READY':
      return [fulfillment === 'DELIVERY' ? 'OUT_FOR_DELIVERY' : 'READY_FOR_PICKUP', 'CANCELLED'];
    case 'OUT_FOR_DELIVERY':
    case 'READY_FOR_PICKUP':
      return ['COMPLETED', 'CANCELLED'];
    default:
      return [];
  }
}

export function canTransition(from: OrderStatusName, to: OrderStatusName, fulfillment: Fulfillment): boolean {
  return nextStatuses(from, fulfillment).includes(to);
}

// ── How long an unpaid order lives ───────────────────────────────────────────
/** Online orders hold stock, so they are short-lived. */
export const ONLINE_ORDER_TTL_MINUTES = 60;
/** Opening a provider checkout keeps the order alive at least this long… */
export const PAYMENT_WINDOW_MINUTES = 45;
/** …but never past this, so retries cannot hold stock indefinitely. */
export const ONLINE_ORDER_MAX_MINUTES = 180;
/** A WhatsApp order waits this long for an attendant (it holds no stock yet). */
export const WHATSAPP_CONFIRM_TTL_MINUTES = 24 * 60;
/** After the attendant confirms (and stock is held) the customer has this long to pay. */
export const WHATSAPP_PAYMENT_TTL_MINUTES = 12 * 60;
