import 'server-only';
import { Prisma, type Section } from '@prisma/client';
import { format } from 'date-fns';
import { prisma } from '@/lib/prisma';
import { calculateOrderTotal, type OrderLineInput } from '@/lib/order-total';
import { type CheckoutInput } from '@/lib/checkout-schema';
import { sectionSlug } from '@/server/catalog';
import { getSettings } from '@/server/settings';
import { generatePickupSlots, isValidPickupSlot, type OpeningHours } from '@/server/pickup';

export class CheckoutError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
  ) {
    super(message);
    this.name = 'CheckoutError';
  }
}

interface CreateOrderResult {
  id: string;
  orderNumber: string;
  totalKobo: number;
}

/** Human-friendly, date-scoped order number with a per-day sequence. */
async function nextOrderNumber(now = new Date()): Promise<string> {
  const datePart = format(now, 'yyyyMMdd');
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const countToday = await prisma.order.count({ where: { placedAt: { gte: startOfDay } } });
  return `FDV-${datePart}-${String(countToday + 1).padStart(4, '0')}`;
}

/**
 * Re-prices the cart from the database, validates fulfillment, computes totals
 * with the tested calculateOrderTotal(), and persists a PENDING_PAYMENT order.
 * Client-supplied prices are ignored entirely.
 */
export async function createPendingOrder(
  input: CheckoutInput,
  actor?: { userId?: string },
): Promise<CreateOrderResult> {
  const settings = await getSettings();

  const productIds = [...new Set(input.items.map((i) => i.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    include: { options: { include: { values: true } } },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  const lineInputs: OrderLineInput[] = [];
  const orderItemData: Prisma.OrderItemCreateWithoutOrderInput[] = [];
  let containsFood = false;

  for (const item of input.items) {
    const product = byId.get(item.productId);
    if (!product) throw new CheckoutError('An item in your cart is no longer available.', 'items');
    if (!product.isAvailable) throw new CheckoutError(`"${product.name}" is currently unavailable.`, 'items');

    if (product.trackInventory && product.stockOnHand < item.quantity) {
      throw new CheckoutError(
        `Only ${product.stockOnHand} of "${product.name}" left in stock.`,
        'items',
      );
    }

    // Validate + price the chosen options against the DB.
    const chosenIds = new Set(item.optionValueIds);
    let optionsTotal = 0;
    const selectedOptions: { optionName: string; valueLabel: string; priceDeltaKobo: number }[] = [];

    for (const option of product.options) {
      const chosenForOption = option.values.filter((v) => chosenIds.has(v.id));
      if (option.required && chosenForOption.length < Math.max(1, option.minSelect)) {
        throw new CheckoutError(`Choose ${option.name} for "${product.name}".`, 'items');
      }
      if (chosenForOption.length > option.maxSelect) {
        throw new CheckoutError(`Too many choices for ${option.name} on "${product.name}".`, 'items');
      }
      for (const value of chosenForOption) {
        if (!value.isAvailable) {
          throw new CheckoutError(`"${value.label}" is unavailable for "${product.name}".`, 'items');
        }
        optionsTotal += value.priceDeltaKobo;
        selectedOptions.push({
          optionName: option.name,
          valueLabel: value.label,
          priceDeltaKobo: value.priceDeltaKobo,
        });
      }
    }

    const slug = sectionSlug(product.section);
    if (slug === 'cafe' || slug === 'restaurant') containsFood = true;

    lineInputs.push({
      section: slug,
      unitPriceKobo: product.priceKobo,
      quantity: item.quantity,
      optionsTotalKobo: optionsTotal,
    });

    orderItemData.push({
      product: { connect: { id: product.id } },
      section: product.section,
      nameSnapshot: product.name,
      unitPriceKobo: product.priceKobo,
      quantity: item.quantity,
      optionsTotalKobo: optionsTotal,
      lineTotalKobo: (product.priceKobo + optionsTotal) * item.quantity,
      selectedOptions: selectedOptions as unknown as Prisma.InputJsonValue,
    });
  }

  // ---- Fulfillment ----
  const orderFulfillment: Partial<Prisma.OrderCreateInput> = {};

  if (input.fulfillmentType === 'DELIVERY') {
    if (!settings.deliveryEnabled) throw new CheckoutError('Delivery is currently unavailable.', 'fulfillmentType');
    const d = input.delivery!;
    Object.assign(orderFulfillment, {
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
    const location = await prisma.pickupLocation.findFirst({
      where: { id: p.pickupLocationId, isActive: true },
    });
    if (!location) throw new CheckoutError('That pickup location is unavailable.', 'pickup');
    const slotOk = isValidPickupSlot(p.pickupSlot, location.openingHours as OpeningHours, {
      leadTimeMinutes: location.leadTimeMinutes,
      slotIntervalMinutes: location.slotIntervalMinutes,
    });
    if (!slotOk) throw new CheckoutError('That pickup time is no longer available.', 'pickup');
    orderFulfillment.pickupLocation = { connect: { id: location.id } };
    orderFulfillment.pickupSlot = new Date(p.pickupSlot);
  }

  // ---- Totals (tested pure function) ----
  const breakdown = calculateOrderTotal({
    lines: lineInputs,
    fulfillment: input.fulfillmentType === 'DELIVERY' ? 'delivery' : 'pickup',
    packagingFeeKobo: settings.packagingFeeKobo,
    deliveryFeeKobo: settings.deliveryFeeFlatKobo,
  });

  const sectionSubtotals: Record<Section, number> = {
    SUPERMARKET: breakdown.sectionSubtotalsKobo.supermarket,
    CAFE: breakdown.sectionSubtotalsKobo.cafe,
    RESTAURANT: breakdown.sectionSubtotalsKobo.restaurant,
  };

  // ---- Persist (retry once on order-number collision) ----
  for (let attempt = 0; attempt < 3; attempt++) {
    const orderNumber = await nextOrderNumber();
    try {
      const order = await prisma.order.create({
        data: {
          orderNumber,
          user: actor?.userId ? { connect: { id: actor.userId } } : undefined,
          guestEmail: input.email,
          guestPhone: input.phone,
          customerName: input.customerName,
          fulfillmentType: input.fulfillmentType,
          status: 'PENDING_PAYMENT',
          customerNote: input.customerNote || null,
          subtotalKobo: breakdown.subtotalKobo,
          packagingFeeKobo: breakdown.packagingFeeKobo,
          deliveryFeeKobo: breakdown.deliveryFeeKobo,
          discountKobo: breakdown.discountKobo,
          totalKobo: breakdown.totalKobo,
          containsFood,
          sectionSubtotals: sectionSubtotals as unknown as Prisma.InputJsonValue,
          ...orderFulfillment,
          items: { create: orderItemData },
          statusEvents: { create: { status: 'PENDING_PAYMENT', note: 'Order placed, awaiting payment' } },
        },
      });

      if (input.fulfillmentType === 'DELIVERY' && input.saveAddress && actor?.userId) {
        await prisma.address
          .create({
            data: {
              userId: actor.userId,
              recipientName: input.customerName,
              phone: input.phone,
              line1: input.delivery!.line1,
              line2: input.delivery!.line2 || null,
              city: input.delivery!.city,
              area: input.delivery!.area || null,
              landmark: input.delivery!.landmark || null,
            },
          })
          .catch(() => undefined);
      }

      return { id: order.id, orderNumber: order.orderNumber, totalKobo: order.totalKobo };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002' &&
        attempt < 2
      ) {
        continue; // order number raced — try the next sequence
      }
      throw err;
    }
  }
  throw new CheckoutError('Could not place the order, please try again.');
}

/** Estimated delivery window copy for the confirmation screen. */
export function estimatedDeliveryText(): string {
  return 'Typically delivered within 45–90 minutes during opening hours.';
}

export { generatePickupSlots };
