import { assertIntegerKobo, sumKobo } from './money';
import { FOOD_SECTIONS, SECTION_SLUGS, type SectionSlug } from './sections';

/**
 * Order-total calculation.
 *
 * Kept as a pure, dependency-free function so it can be unit tested in isolation
 * and reused by the cart UI, checkout server action and admin order editor.
 * Every amount is integer kobo (see money.ts).
 *
 * Rules (v1):
 *  - Line total  = (unit price + per-unit option adjustments) × quantity
 *  - Subtotal    = Σ line totals
 *  - Packaging fee: flat, charged once, only if the order contains ≥1 food
 *    (café/bakery/restaurant) item. Supermarket-only orders pay no packaging fee.
 *  - Delivery fee: flat, charged only when fulfillment === 'delivery'.
 *  - Discount: absolute amount off the subtotal, clamped to [0, subtotal].
 *  - Total = subtotal − discount + packaging fee + delivery fee (never < 0).
 */

export type FulfillmentType = 'delivery' | 'pickup';

export interface OrderLineInput {
  section: SectionSlug;
  /** Base price of the product / menu item, in kobo. */
  unitPriceKobo: number;
  /** Whole number of units, ≥ 1. */
  quantity: number;
  /** Sum of selected option price deltas for ONE unit, in kobo. Default 0. */
  optionsTotalKobo?: number;
}

export interface OrderTotalInput {
  lines: readonly OrderLineInput[];
  fulfillment: FulfillmentType;
  /** Configured flat packaging fee (Settings). */
  packagingFeeKobo: number;
  /** Configured flat delivery fee (Settings). Ignored for pickup. */
  deliveryFeeKobo: number;
  /** Optional absolute discount off the subtotal. Default 0. */
  discountKobo?: number;
}

export interface OrderTotalBreakdown {
  lineTotalsKobo: number[];
  sectionSubtotalsKobo: Record<SectionSlug, number>;
  subtotalKobo: number;
  /** Effective packaging fee (0 when the order has no food items). */
  packagingFeeKobo: number;
  /** Effective delivery fee (0 for pickup). */
  deliveryFeeKobo: number;
  /** Effective discount after clamping. */
  discountKobo: number;
  totalKobo: number;
  containsFoodItems: boolean;
}

function emptySectionSubtotals(): Record<SectionSlug, number> {
  return SECTION_SLUGS.reduce(
    (acc, slug) => {
      acc[slug] = 0;
      return acc;
    },
    {} as Record<SectionSlug, number>,
  );
}

export function calculateOrderTotal(input: OrderTotalInput): OrderTotalBreakdown {
  const { lines, fulfillment } = input;

  assertIntegerKobo(input.packagingFeeKobo);
  assertIntegerKobo(input.deliveryFeeKobo);
  if (input.packagingFeeKobo < 0 || input.deliveryFeeKobo < 0) {
    throw new RangeError('Fees must not be negative');
  }

  const sectionSubtotalsKobo = emptySectionSubtotals();
  const lineTotalsKobo: number[] = [];

  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new RangeError(`Invalid line quantity: ${line.quantity}`);
    }
    assertIntegerKobo(line.unitPriceKobo);
    const optionsPerUnit = line.optionsTotalKobo ?? 0;
    assertIntegerKobo(optionsPerUnit);
    if (line.unitPriceKobo < 0 || optionsPerUnit < 0) {
      throw new RangeError('Line prices must not be negative');
    }

    const lineTotal = (line.unitPriceKobo + optionsPerUnit) * line.quantity;
    lineTotalsKobo.push(lineTotal);
    sectionSubtotalsKobo[line.section] += lineTotal;
  }

  const subtotalKobo = sumKobo(lineTotalsKobo);

  const containsFoodItems = lines.some((l) => FOOD_SECTIONS.includes(l.section));
  const packagingFeeKobo = containsFoodItems ? input.packagingFeeKobo : 0;
  const deliveryFeeKobo = fulfillment === 'delivery' ? input.deliveryFeeKobo : 0;

  const requestedDiscount = input.discountKobo ?? 0;
  assertIntegerKobo(requestedDiscount);
  const discountKobo = Math.max(0, Math.min(requestedDiscount, subtotalKobo));

  const totalKobo = Math.max(0, subtotalKobo - discountKobo + packagingFeeKobo + deliveryFeeKobo);

  return {
    lineTotalsKobo,
    sectionSubtotalsKobo,
    subtotalKobo,
    packagingFeeKobo,
    deliveryFeeKobo,
    discountKobo,
    totalKobo,
    containsFoodItems,
  };
}
