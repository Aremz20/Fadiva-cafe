import { describe, expect, it } from 'vitest';
import { calculateOrderTotal, type OrderLineInput } from '@/lib/order-total';

const PACKAGING = 20000; // ₦200 flat packaging fee
const DELIVERY = 150000; // ₦1,500 flat delivery fee

const supermarketLine: OrderLineInput = {
  section: 'supermarket',
  unitPriceKobo: 250000,
  quantity: 2,
};
const cafeLine: OrderLineInput = {
  section: 'cafe',
  unitPriceKobo: 120000,
  quantity: 1,
};
const restaurantLineWithOptions: OrderLineInput = {
  section: 'restaurant',
  unitPriceKobo: 550000,
  quantity: 2,
  optionsTotalKobo: 50000, // e.g. "add grilled chicken" per unit
};

describe('calculateOrderTotal', () => {
  it('computes line totals, subtotal and per-section subtotals', () => {
    const r = calculateOrderTotal({
      lines: [supermarketLine, cafeLine, restaurantLineWithOptions],
      fulfillment: 'pickup',
      packagingFeeKobo: PACKAGING,
      deliveryFeeKobo: DELIVERY,
    });

    expect(r.lineTotalsKobo).toEqual([500000, 120000, 1200000]);
    expect(r.subtotalKobo).toBe(1820000);
    expect(r.sectionSubtotalsKobo).toEqual({
      supermarket: 500000,
      cafe: 120000,
      bakery: 0,
      restaurant: 1200000,
    });
  });

  it('charges the packaging fee once when the order contains any food item', () => {
    const r = calculateOrderTotal({
      lines: [supermarketLine, cafeLine],
      fulfillment: 'pickup',
      packagingFeeKobo: PACKAGING,
      deliveryFeeKobo: DELIVERY,
    });
    expect(r.containsFoodItems).toBe(true);
    expect(r.packagingFeeKobo).toBe(PACKAGING);
    expect(r.totalKobo).toBe(500000 + 120000 + PACKAGING);
  });

  it('does not charge a packaging fee for a supermarket-only order', () => {
    const r = calculateOrderTotal({
      lines: [supermarketLine],
      fulfillment: 'pickup',
      packagingFeeKobo: PACKAGING,
      deliveryFeeKobo: DELIVERY,
    });
    expect(r.containsFoodItems).toBe(false);
    expect(r.packagingFeeKobo).toBe(0);
    expect(r.totalKobo).toBe(500000);
  });

  it('adds the delivery fee only for delivery', () => {
    const base = {
      lines: [cafeLine],
      packagingFeeKobo: PACKAGING,
      deliveryFeeKobo: DELIVERY,
    } as const;

    expect(calculateOrderTotal({ ...base, fulfillment: 'pickup' }).deliveryFeeKobo).toBe(0);
    expect(calculateOrderTotal({ ...base, fulfillment: 'delivery' }).deliveryFeeKobo).toBe(DELIVERY);
    expect(calculateOrderTotal({ ...base, fulfillment: 'delivery' }).totalKobo).toBe(
      120000 + PACKAGING + DELIVERY,
    );
  });

  it('clamps the discount to the subtotal and never returns a negative total', () => {
    const r = calculateOrderTotal({
      lines: [cafeLine],
      fulfillment: 'pickup',
      packagingFeeKobo: 0,
      deliveryFeeKobo: 0,
      discountKobo: 999999,
    });
    expect(r.discountKobo).toBe(120000);
    expect(r.totalKobo).toBe(0);
  });

  it('applies discount before fees', () => {
    const r = calculateOrderTotal({
      lines: [restaurantLineWithOptions],
      fulfillment: 'delivery',
      packagingFeeKobo: PACKAGING,
      deliveryFeeKobo: DELIVERY,
      discountKobo: 200000,
    });
    // subtotal 1,200,000 − 200,000 + 20,000 + 150,000
    expect(r.totalKobo).toBe(1170000);
  });

  it('rejects invalid quantities and non-integer money', () => {
    expect(() =>
      calculateOrderTotal({
        lines: [{ section: 'cafe', unitPriceKobo: 100000, quantity: 0 }],
        fulfillment: 'pickup',
        packagingFeeKobo: 0,
        deliveryFeeKobo: 0,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateOrderTotal({
        lines: [{ section: 'cafe', unitPriceKobo: 100.5, quantity: 1 }],
        fulfillment: 'pickup',
        packagingFeeKobo: 0,
        deliveryFeeKobo: 0,
      }),
    ).toThrow(RangeError);
  });

  it('rejects negative fees', () => {
    expect(() =>
      calculateOrderTotal({
        lines: [cafeLine],
        fulfillment: 'pickup',
        packagingFeeKobo: -1,
        deliveryFeeKobo: 0,
      }),
    ).toThrow(RangeError);
  });
});
