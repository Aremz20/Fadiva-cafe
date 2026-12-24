import 'server-only';
import { Prisma, type Section } from '@prisma/client';
import { formatBusiness } from '@/lib/business-time';
import type { CheckoutInput } from '@/lib/checkout-schema';
import { newAccessToken, randomCode } from '@/lib/ids';
import {
  ONLINE_ORDER_TTL_MINUTES,
  WHATSAPP_CONFIRM_TTL_MINUTES,
  WHATSAPP_PAYMENT_TTL_MINUTES,
} from '@/lib/order-status';
import { calculateOrderTotal, type OrderTotalBreakdown } from '@/lib/order-total';
import { prisma } from '@/lib/prisma';
import { priceItems, toOrderLine, type PricedLine } from '@/server/cart-pricing';
import { sectionSlug } from '@/server/catalog';
import { isValidPickupSlot, type OpeningHours } from '@/server/pickup';
import { getSettings } from '@/server/settings';
import { lockOrder, TransitionError } from './order-lifecycle';
import { OutOfStockError, reserveStock } from './stock';

export class CheckoutError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
    /** Set when the cart itself is out of date and should be refreshed. */
    public readonly code?: 'cart_changed' | 'price_changed',
  ) {
    super(message);
    this.name = 'CheckoutError';
  }
}

export interface CreateOrderResult {
  id: string;
  orderNumber: string;
  accessToken: string;
  totalKobo: number;
}

/**
 * e.g. FDV-20261222-K7M3Q. Short enough to read out on WhatsApp. The random
 * part means numbers don't reveal how many orders the shop takes and can't be
 * walked through; it is still only a label, never proof of ownership.
 */
export function newOrderNumber(now = new Date()): string {
  return `FDV-${formatBusiness(now, 'yyyyMMdd')}-${randomCode(5)}`;
}

function sectionSubtotalsJson(breakdown: OrderTotalBreakdown): Prisma.InputJsonValue {
  const value: Record<Section, number> = {
    SUPERMARKET: breakdown.sectionSubtotalsKobo.supermarket,
    CAFE: breakdown.sectionSubtotalsKobo.cafe,
    BAKERY: breakdown.sectionSubtotalsKobo.bakery,
    RESTAURANT: breakdown.sectionSubtotalsKobo.restaurant,
  };
  return value as unknown as Prisma.InputJsonValue;
}

/**
 * Re-prices the cart from the database, validates fulfilment, computes totals
 * with the tested calculateOrderTotal(), and saves an unpaid order.
 *
 *  ONLINE    PENDING_PAYMENT, stock held for an hour
 *  WHATSAPP  PENDING_CONFIRMATION, no stock held until an attendant confirms
 */
export async function createPendingOrder(input: CheckoutInput): Promise<CreateOrderResult> {
  const settings = await getSettings();
  const channel = input.method;

  const priced: PricedLine[] = [];
  for (const line of await priceItems(input.items)) {
    if (!line.ok) throw new CheckoutError(line.message, 'items', 'cart_changed');
    priced.push(line);
  }

  // ---- Fulfilment ----
  const fulfillment: Partial<Prisma.OrderCreateInput> = {};
  if (input.fulfillmentType === 'DELIVERY') {
    if (!settings.deliveryEnabled) throw new CheckoutError('Delivery is currently unavailable.', 'fulfillmentType');
    if (settings.deliveryFeeByLocation && channel === 'ONLINE') {
      throw new CheckoutError(
        'Delivery is priced for your address, so please send this order on WhatsApp, or choose pickup to pay now.',
        'items',
        'price_changed',
      );
    }
    const d = input.delivery!;
    Object.assign(fulfillment, {
      deliveryLine1: d.line1,
      deliveryLine2: d.line2 || null,
      deliveryCity: d.city,
      deliveryArea: d.area || null,
      deliveryLandmark: d.landmark || null,
      deliveryPhone: input.phone,
    });
  } else {
    if (!settings.pickupEnabled) throw new CheckoutError('Pickup is currently unavailable.', 'fulfillmentType');
    const p = input.pickup!;
    const location = await prisma.pickupLocation.findFirst({ where: { id: p.pickupLocationId, isActive: true } });
    if (!location) throw new CheckoutError('That pickup location is unavailable.', 'pickup');
    const slotOk = isValidPickupSlot(p.pickupSlot, location.openingHours as OpeningHours, {
      leadTimeMinutes: location.leadTimeMinutes,
      slotIntervalMinutes: location.slotIntervalMinutes,
    });
    if (!slotOk) throw new CheckoutError('That pickup time is no longer available. Choose another.', 'pickup');
    fulfillment.pickupLocation = { connect: { id: location.id } };
    fulfillment.pickupSlot = new Date(p.pickupSlot);
  }

  // ---- Totals (tested pure function) ----
  const breakdown = calculateOrderTotal({
    lines: priced.map(toOrderLine),
    fulfillment: input.fulfillmentType === 'DELIVERY' ? 'delivery' : 'pickup',
    packagingFeeKobo: settings.packagingFeeKobo,
    deliveryFeeKobo: settings.deliveryFeeByLocation ? 0 : settings.deliveryFeeFlatKobo,
  });
  if (input.expectedTotalKobo != null && input.expectedTotalKobo !== breakdown.totalKobo) {
    throw new CheckoutError(
      'Some prices changed since you filled your cart. We have updated your total. Please check it and try again.',
      'items',
      'price_changed',
    );
  }

  const now = new Date();
  const ttl = channel === 'WHATSAPP' ? WHATSAPP_CONFIRM_TTL_MINUTES : ONLINE_ORDER_TTL_MINUTES;
  const status = channel === 'WHATSAPP' ? 'PENDING_CONFIRMATION' : 'PENDING_PAYMENT';

  // ---- Persist + hold stock together ----
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            orderNumber: newOrderNumber(now),
            accessToken: newAccessToken(),
            channel,
            status,
            expiresAt: new Date(now.getTime() + ttl * 60_000),
            guestEmail: input.email.toLowerCase(),
            guestPhone: input.phone,
            customerName: input.customerName,
            fulfillmentType: input.fulfillmentType,
            customerNote: input.customerNote || null,
            subtotalKobo: breakdown.subtotalKobo,
            packagingFeeKobo: breakdown.packagingFeeKobo,
            deliveryFeeKobo: breakdown.deliveryFeeKobo,
            discountKobo: breakdown.discountKobo,
            totalKobo: breakdown.totalKobo,
            containsFood: breakdown.containsFoodItems,
            sectionSubtotals: sectionSubtotalsJson(breakdown),
            ...fulfillment,
            items: {
              create: priced.map((line) => ({
                product: { connect: { id: line.product.id } },
                section: line.section,
                nameSnapshot: line.product.name,
                unitPriceKobo: line.product.priceKobo,
                quantity: line.quantity,
                optionsTotalKobo: line.optionsTotalKobo,
                lineTotalKobo: (line.product.priceKobo + line.optionsTotalKobo) * line.quantity,
                selectedOptions: line.selectedOptions as unknown as Prisma.InputJsonValue,
              })),
            },
            statusEvents: {
              create: {
                status,
                note: channel === 'WHATSAPP' ? 'Sent to WhatsApp, awaiting an attendant' : 'Order placed, awaiting payment',
              },
            },
          },
          select: { id: true, orderNumber: true, accessToken: true, totalKobo: true },
        });
        if (channel === 'ONLINE') await reserveStock(tx, order.id);
        return order;
      });
    } catch (err) {
      if (err instanceof OutOfStockError) throw new CheckoutError(err.message, 'items', 'cart_changed');
      const collided = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (collided && attempt < 4) continue; // order number clash: draw another
      throw err;
    }
  }
}

export interface ConfirmWhatsappInput {
  orderId: string;
  /** New quantity per order line; 0 removes the line. Missing lines are unchanged. */
  quantities: Record<string, number>;
  deliveryFeeKobo: number;
  discountKobo: number;
  note?: string | null;
}

/**
 * An attendant has spoken to the customer: settle quantities, delivery fee and
 * any discount, hold the stock, and open the order for payment. Item prices are
 * the ones saved with the order; the total is recomputed here, never typed in.
 */
export async function confirmWhatsappOrder(
  input: ConfirmWhatsappInput,
  actorId: string,
): Promise<{ orderNumber: string; totalKobo: number }> {
  return prisma.$transaction(async (tx) => {
    const order = await lockOrder(tx, input.orderId);
    if (order.channel !== 'WHATSAPP' || order.status !== 'PENDING_CONFIRMATION') {
      throw new TransitionError('This order is not waiting for confirmation any more. Refresh to see its status.');
    }

    const items = await tx.orderItem.findMany({ where: { orderId: order.id } });
    const kept: typeof items = [];
    const changes: { item: string; from: number; to: number }[] = [];
    for (const item of items) {
      const quantity = input.quantities[item.id] ?? item.quantity;
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 999) {
        throw new TransitionError(`Enter a whole quantity for ${item.nameSnapshot}.`);
      }
      if (quantity !== item.quantity) changes.push({ item: item.nameSnapshot, from: item.quantity, to: quantity });
      if (quantity === 0) {
        await tx.orderItem.delete({ where: { id: item.id } });
        continue;
      }
      if (quantity !== item.quantity) {
        await tx.orderItem.update({
          where: { id: item.id },
          data: { quantity, lineTotalKobo: (item.unitPriceKobo + item.optionsTotalKobo) * quantity },
        });
      }
      kept.push({ ...item, quantity });
    }
    if (kept.length === 0) {
      throw new TransitionError('Every item was removed. Cancel the order instead.');
    }

    const settings = await tx.settings.findUnique({ where: { id: 'singleton' }, select: { packagingFeeKobo: true } });
    const breakdown = calculateOrderTotal({
      lines: kept.map((i) => ({
        section: sectionSlug(i.section),
        unitPriceKobo: i.unitPriceKobo,
        optionsTotalKobo: i.optionsTotalKobo,
        quantity: i.quantity,
      })),
      fulfillment: order.fulfillmentType === 'DELIVERY' ? 'delivery' : 'pickup',
      packagingFeeKobo: order.containsFood ? order.packagingFeeKobo : (settings?.packagingFeeKobo ?? 0),
      deliveryFeeKobo: input.deliveryFeeKobo,
      discountKobo: input.discountKobo,
    });
    if (breakdown.totalKobo <= 0) throw new TransitionError('The final amount must be more than zero.');

    await reserveStock(tx, order.id);

    const now = new Date();
    await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'PENDING_PAYMENT',
        confirmedAt: now,
        expiresAt: new Date(now.getTime() + WHATSAPP_PAYMENT_TTL_MINUTES * 60_000),
        subtotalKobo: breakdown.subtotalKobo,
        packagingFeeKobo: breakdown.packagingFeeKobo,
        deliveryFeeKobo: breakdown.deliveryFeeKobo,
        discountKobo: breakdown.discountKobo,
        totalKobo: breakdown.totalKobo,
        containsFood: breakdown.containsFoodItems,
        sectionSubtotals: sectionSubtotalsJson(breakdown),
      },
    });
    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        status: 'PENDING_PAYMENT',
        actorId,
        note: input.note || 'Stock and final amount confirmed by an attendant',
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: 'order.whatsapp_confirmed',
        entity: 'Order',
        entityId: order.id,
        meta: { fromKobo: order.totalKobo, toKobo: breakdown.totalKobo, changes },
      },
    });
    return { orderNumber: order.orderNumber, totalKobo: breakdown.totalKobo };
  });
}
