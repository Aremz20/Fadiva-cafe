import { beforeEach, describe, expect, it } from 'vitest';
import { transitionOrder } from '@/server/order-lifecycle';
import { expireOverdueOrders } from '@/server/maintenance';
import { findOrderToken, getOrderByToken } from '@/server/order-view';
import { confirmWhatsappOrder } from '@/server/orders';
import { decide, line, orderRow, paidOrder, placeOnline, placeWhatsapp, prisma, product, settled, startPayment, stockOf, user, withOption } from './fixtures';

const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

describe('creating an order', () => {
  it('prices a cart from all three sections out of the database, with both fees', async () => {
    const [rice, juice, jollof] = await Promise.all([
      product('SUPERMARKET', { priceKobo: 950_000, stock: 5 }),
      product('CAFE', { priceKobo: 200_000 }),
      product('RESTAURANT', { priceKobo: 350_000 }),
    ]);
    // A tampered client can add whatever fields it likes.
    const cheat = { ...line(rice, 2), unitPriceKobo: 1, priceKobo: 1 };
    const order = await placeOnline([cheat, line(juice, 1), line(jollof, 1)]);

    const saved = await orderRow(order.id);
    expect(saved.subtotalKobo).toBe(950_000 * 2 + 200_000 + 350_000);
    expect(saved.packagingFeeKobo).toBe(20_000);
    expect(saved.deliveryFeeKobo).toBe(150_000);
    expect(saved.totalKobo).toBe(saved.subtotalKobo + 170_000);
    expect(new Set(saved.items.map((i) => i.section))).toEqual(new Set(['SUPERMARKET', 'CAFE', 'RESTAURANT']));
    expect(saved.guestEmail).toBe('ada@example.com');
  });

  it('charges no packaging on a supermarket-only order', async () => {
    const order = await placeOnline([line(await product('SUPERMARKET', { stock: 5 }))]);
    expect((await orderRow(order.id)).packagingFeeKobo).toBe(0);
  });

  it('stops when the total on screen is out of date', async () => {
    const p = await product('CAFE', { priceKobo: 200_000 });
    await expect(placeOnline([line(p)], { expectedTotalKobo: 300_000 })).rejects.toMatchObject({ code: 'price_changed' });
    await expect(placeOnline([line(p)], { expectedTotalKobo: 370_000 })).resolves.toBeTruthy();
  });

  it('refuses an option that no longer exists instead of quietly dropping it', async () => {
    const p = await product('RESTAURANT');
    const opt = await withOption(p.id, false);
    const ids = [opt.values[1]!.id];
    await prisma.productOptionValue.delete({ where: { id: ids[0] } });
    await expect(placeOnline([line(p, 1, ids)])).rejects.toMatchObject({ code: 'cart_changed' });
  });

  it('asks for a required option', async () => {
    const p = await product('RESTAURANT');
    await withOption(p.id);
    await expect(placeOnline([line(p)])).rejects.toThrow(/Choose Sauce/);
  });

  it('refuses products that are off sale or in a hidden category', async () => {
    const off = await product('CAFE');
    await prisma.product.update({ where: { id: off.id }, data: { isAvailable: false } });
    await expect(placeOnline([line(off)])).rejects.toThrow(/unavailable/);
    const hidden = await product('CAFE');
    await prisma.category.update({ where: { id: hidden.categoryId }, data: { isActive: false } });
    await expect(placeOnline([line(hidden)])).rejects.toThrow(/unavailable/);
  });

  it('refuses a pickup time that is not offered', async () => {
    const p = await product('CAFE');
    const loc = await prisma.pickupLocation.create({
      data: { name: 'Store', line1: 'x', city: 'Lagos', openingHours: { mon: { open: '09:00', close: '10:00' } } },
    });
    const bad = { fulfillmentType: 'PICKUP' as const, delivery: undefined, pickup: { pickupLocationId: loc.id, pickupSlot: '2030-01-01T03:33:00.000Z' } };
    await expect(placeOnline([line(p)], bad)).rejects.toMatchObject({ field: 'pickup' });
  });
});

describe('stock', () => {
  it('sells the last unit once, however many people press the button together', async () => {
    const p = await product('SUPERMARKET', { stock: 1 });
    const { ok, failed } = await settled(Array.from({ length: 12 }, () => placeOnline([line(p)])));
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(11);
    for (const e of failed) expect(e.message).toMatch(/sold out|left in stock/);
    expect(await stockOf(p.id)).toEqual({ onHand: 1, held: 1 });
  });

  it('never oversells when buyers want different amounts', async () => {
    const p = await product('SUPERMARKET', { stock: 10 });
    const { ok } = await settled([4, 4, 4, 3, 2, 5].map((q) => placeOnline([line(p, q)])));
    const { held } = await stockOf(p.id);
    const sold = (await Promise.all(ok.map((o) => orderRow(o.id)))).reduce((sum, o) => sum + o.items[0]!.quantity, 0);
    expect(held).toBe(sold);
    expect(held).toBeLessThanOrEqual(10);
  });

  it('counts the same product on two lines together', async () => {
    const p = await product('SUPERMARKET', { stock: 3 });
    const opt = await withOption(p.id);
    const items = [line(p, 2, [opt.values[0]!.id]), line(p, 2, [opt.values[1]!.id])];
    await expect(placeOnline(items)).rejects.toMatchObject({ code: 'cart_changed' });
    expect(await stockOf(p.id)).toEqual({ onHand: 3, held: 0 });
  });

  it('holds nothing if any line of the order is short', async () => {
    const [a, b] = [await product('SUPERMARKET', { stock: 5 }), await product('SUPERMARKET', { stock: 0 })];
    await expect(placeOnline([line(a), line(b)])).rejects.toThrow();
    expect(await stockOf(a.id)).toEqual({ onHand: 5, held: 0 });
  });

  it('comes off the shelf when paid and goes back when a paid order is cancelled', async () => {
    const p = await product('SUPERMARKET', { stock: 5 });
    const admin = await user('ADMIN');
    const order = await paidOrder([line(p, 2)]);
    expect(await stockOf(p.id)).toEqual({ onHand: 3, held: 0 });

    await transitionOrder({ orderId: order.id, to: 'CANCELLED', actorId: admin.id });
    expect(await stockOf(p.id)).toEqual({ onHand: 5, held: 0 });
    const saved = await orderRow(order.id);
    expect(saved.transactions[0]!.status).toBe('REFUND_REQUESTED');
    expect(saved.attentionReason).toMatch(/Refund/);
  });

  it('is released when an unpaid order is cancelled', async () => {
    const p = await product('SUPERMARKET', { stock: 5 });
    const order = await placeOnline([line(p, 2)]);
    await transitionOrder({ orderId: order.id, to: 'CANCELLED', actorId: (await user('ADMIN')).id });
    expect(await stockOf(p.id)).toEqual({ onHand: 5, held: 0 });
  });

  it('cannot go below zero, even by a direct write', async () => {
    const p = await product('SUPERMARKET', { stock: 1 });
    await expect(prisma.product.update({ where: { id: p.id }, data: { stockOnHand: -1 } })).rejects.toThrow();
  });
});

describe('expiry', () => {
  it('expires an unpaid order and frees its stock, but not before its time', async () => {
    const p = await product('SUPERMARKET', { stock: 1 });
    const order = await placeOnline([line(p)]);
    expect((await expireOverdueOrders(later(30))).expired).toBe(0);
    expect((await expireOverdueOrders(later(61))).expired).toBe(1);
    expect((await orderRow(order.id)).status).toBe('EXPIRED');
    expect(await stockOf(p.id)).toEqual({ onHand: 1, held: 0 });
    await expect(placeOnline([line(p)])).resolves.toBeTruthy();
  });

  it('asks the provider first: a payment that went through is honoured, not expired', async () => {
    const p = await product('SUPERMARKET', { stock: 1 });
    const order = await placeOnline([line(p)]);
    const { reference } = await startPayment(order.id);
    // The provider knows it was paid, but its webhook never reached us.
    await prisma.paymentWebhookEvent.create({
      data: { provider: 'OPAY', eventId: 'lost', payloadHash: 'x', signatureValid: true, rawPayload: { reference, decision: 'success' } },
    });
    expect(await expireOverdueOrders(later(240))).toMatchObject({ expired: 0, paid: 1 });
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
  });

  it('cannot be stretched for ever by opening payment pages', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    await prisma.order.update({ where: { id: order.id }, data: { placedAt: later(-175), expiresAt: later(1) } });
    await startPayment(order.id);
    const { expiresAt } = await orderRow(order.id);
    expect(expiresAt!.getTime()).toBeLessThanOrEqual(later(6).getTime());
  });
});

describe('status changes', () => {
  it('cannot mark an unpaid order as received by hand', async () => {
    const admin = await user('ADMIN');
    const order = await placeOnline([line(await product('CAFE'))]);
    for (const to of ['RECEIVED', 'PREPARING', 'COMPLETED'] as const) {
      await expect(transitionOrder({ orderId: order.id, to, actorId: admin.id })).rejects.toThrow(/can't be moved/);
    }
  });

  it('walks a paid order through to completed, one step at a time', async () => {
    const admin = await user('ADMIN');
    const order = await paidOrder([line(await product('CAFE'))]);
    await expect(transitionOrder({ orderId: order.id, to: 'COMPLETED', actorId: admin.id })).rejects.toThrow();
    for (const to of ['PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED'] as const) {
      expect((await transitionOrder({ orderId: order.id, to, actorId: admin.id })).changed).toBe(true);
    }
    await expect(transitionOrder({ orderId: order.id, to: 'CANCELLED', actorId: admin.id })).rejects.toThrow();
  });
});

describe('WhatsApp orders', () => {
  it('wait for an attendant: not payable, not paid, no stock held', async () => {
    const p = await product('SUPERMARKET', { stock: 2 });
    const order = await placeWhatsapp([line(p, 2)]);
    const saved = await orderRow(order.id);
    expect(saved).toMatchObject({ status: 'PENDING_CONFIRMATION', channel: 'WHATSAPP', paidAt: null });
    expect(await stockOf(p.id)).toEqual({ onHand: 2, held: 0 });
    await expect(startPayment(order.id)).rejects.toThrow(/attendant needs to confirm/);
  });

  it('are re-priced on the server like any other order', async () => {
    const p = await product('CAFE', { priceKobo: 200_000 });
    const order = await placeWhatsapp([{ ...line(p, 3), unitPriceKobo: 1 } as ReturnType<typeof line>]);
    expect(order.totalKobo).toBe(600_000 + 20_000 + 150_000);
  });

  it('confirming sets the final amount from saved prices, holds stock and opens payment', async () => {
    const [rice, juice] = [await product('SUPERMARKET', { priceKobo: 500_000, stock: 4 }), await product('CAFE', { priceKobo: 200_000 })];
    const order = await placeWhatsapp([line(rice, 3), line(juice, 1)]);
    // Prices moving after the customer ordered must not change what they agreed to.
    await prisma.product.update({ where: { id: rice.id }, data: { priceKobo: 999_900 } });
    const items = (await orderRow(order.id)).items;
    const riceLine = items.find((i) => i.productId === rice.id)!;
    const juiceLine = items.find((i) => i.productId === juice.id)!;

    const { totalKobo } = await confirmWhatsappOrder(
      { orderId: order.id, quantities: { [riceLine.id]: 2, [juiceLine.id]: 0 }, deliveryFeeKobo: 250_000, discountKobo: 50_000 },
      (await user('ADMIN')).id,
    );
    // Juice removed, so there is no food left and no packaging fee either.
    expect(totalKobo).toBe(2 * 500_000 + 250_000 - 50_000);
    expect(await stockOf(rice.id)).toEqual({ onHand: 4, held: 2 });

    const { reference } = await startPayment(order.id);
    await decide(reference, 'success');
    const paid = await orderRow(order.id);
    expect(paid.status).toBe('RECEIVED');
    expect(paid.transactions[0]!.amountPaidKobo).toBe(totalKobo);
    expect(await stockOf(rice.id)).toEqual({ onHand: 2, held: 0 });
  });

  it('cannot be confirmed for more than is in stock, or twice', async () => {
    const admin = await user('ADMIN');
    const p = await product('SUPERMARKET', { stock: 1 });
    const order = await placeWhatsapp([line(p, 1)]);
    const input = { orderId: order.id, quantities: {}, deliveryFeeKobo: 0, discountKobo: 0 };
    const lineId = (await orderRow(order.id)).items[0]!.id;
    await expect(confirmWhatsappOrder({ ...input, quantities: { [lineId]: 5 } }, admin.id)).rejects.toThrow(/Only 1/);
    expect((await orderRow(order.id)).items[0]!.quantity).toBe(1);

    const { ok, failed } = await settled([1, 2, 3].map(() => confirmWhatsappOrder(input, admin.id)));
    expect([ok.length, failed.length]).toEqual([1, 2]);
    expect(await stockOf(p.id)).toEqual({ onHand: 1, held: 1 });
  });
});

describe('delivery priced by location', () => {
  beforeEach(() => prisma.settings.updateMany({ data: { deliveryFeeByLocation: true } }));

  it('takes a delivery order on WhatsApp with no fee, then adds the one staff agree', async () => {
    const order = await placeWhatsapp([line(await product('CAFE', { priceKobo: 200_000 }))], { expectedTotalKobo: 220_000 });
    expect(await orderRow(order.id)).toMatchObject({ deliveryFeeKobo: 0, totalKobo: 220_000 });
    const { totalKobo } = await confirmWhatsappOrder(
      { orderId: order.id, quantities: {}, deliveryFeeKobo: 310_000, discountKobo: 0 },
      (await user('ADMIN')).id,
    );
    expect(totalKobo).toBe(530_000);
  });

  it('refuses online payment for a delivery nobody has priced', async () => {
    const p = await product('CAFE');
    await expect(placeOnline([line(p)])).rejects.toThrow(/WhatsApp/);
    expect(await prisma.order.count()).toBe(0);
  });
});

describe('guest access', () => {
  it('opens an order by its token and nothing else', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    expect(order.accessToken.length).toBeGreaterThanOrEqual(43);
    expect((await getOrderByToken(order.accessToken))?.id).toBe(order.id);
    expect(await getOrderByToken(order.orderNumber)).toBeNull();
    expect(await getOrderByToken(order.id)).toBeNull();
    expect(await getOrderByToken(`${order.accessToken}x`)).toBeNull();
  });

  it('finds an order by number and the right email, in any letter case', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    expect(await findOrderToken(` ${order.orderNumber.toLowerCase()} `, 'ADA@example.com ')).toBe(order.accessToken);
  });

  it.each(['%', '_da@example.com', '%@example.com', 'ada@example', '', 'someone@example.com'])(
    'does not accept %j as the email',
    async (guess) => {
      const order = await placeOnline([line(await product('CAFE'))]);
      expect(await findOrderToken(order.orderNumber, guess)).toBeNull();
    },
  );

  it('gives orders numbers that do not count up', async () => {
    const p = await product('CAFE');
    const numbers = (await Promise.all(Array.from({ length: 8 }, () => placeOnline([line(p)])))).map((o) => o.orderNumber);
    expect(new Set(numbers).size).toBe(8);
    for (const nr of numbers) expect(nr).toMatch(/^FDV-\d{8}-[2-9A-HJ-NP-TV-Z]{5}$/);
  });
});
