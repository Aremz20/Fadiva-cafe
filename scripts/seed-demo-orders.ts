/**
 * Creates a handful of paid + in-progress demo orders so the admin dashboard
 * and reports have something to show. Safe to re-run (adds more each time).
 *
 * Run: npm run seed:demo-orders
 */
import { prisma } from '../src/lib/prisma';
import { createPendingOrder } from '../src/server/orders';
import { initiatePaymentForOrder, ingestWebhook } from '../src/server/payments/service';
import { generatePickupSlots } from '../src/server/pickup';

async function pickup() {
  const loc = await prisma.pickupLocation.findFirstOrThrow({ where: { isActive: true } });
  const slots = generatePickupSlots(loc.openingHours as never, {
    leadTimeMinutes: loc.leadTimeMinutes,
    slotIntervalMinutes: loc.slotIntervalMinutes,
    days: 5,
  });
  return { pickupLocationId: loc.id, pickupSlot: slots[0]!.value };
}

async function main() {
  const [juice, jollof, rice, chicken] = await Promise.all([
    prisma.product.findFirstOrThrow({ where: { slug: 'fresh-orange-juice' } }),
    prisma.product.findFirstOrThrow({ where: { slug: 'jollof-rice' } }),
    prisma.product.findFirstOrThrow({ where: { slug: 'long-grain-rice-5kg' } }),
    prisma.product.findFirstOrThrow({ where: { slug: 'grilled-chicken', section: 'RESTAURANT' }, include: { options: { include: { values: true } } } }),
  ]);
  const grilled = chicken.options[0]?.values.find((v) => v.label === 'Grilled');

  const carts = [
    { items: [{ productId: juice.id, quantity: 2, optionValueIds: [] }, { productId: jollof.id, quantity: 1, optionValueIds: [] }], fulfillmentType: 'DELIVERY' as const },
    { items: [{ productId: rice.id, quantity: 1, optionValueIds: [] }], fulfillmentType: 'PICKUP' as const },
    { items: [{ productId: chicken.id, quantity: 2, optionValueIds: grilled ? [grilled.id] : [] }, { productId: jollof.id, quantity: 2, optionValueIds: [] }], fulfillmentType: 'PICKUP' as const },
  ];

  for (const [i, cart] of carts.entries()) {
    const created = await createPendingOrder({
      items: cart.items,
      customerName: ['Ada Obi', 'Bode Alli', 'Chidi Nwosu'][i]!,
      email: [`ada${Date.now()}@ex.com`, `bode${Date.now()}@ex.com`, `chidi${Date.now()}@ex.com`][i]!,
      phone: '+2348030000000',
      fulfillmentType: cart.fulfillmentType,
      delivery: cart.fulfillmentType === 'DELIVERY' ? { line1: '5 Awolowo Rd', city: 'Lagos', line2: '', area: 'Ikoyi', landmark: '' } : undefined,
      pickup: cart.fulfillmentType === 'PICKUP' ? await pickup() : undefined,
    });
    const order = await prisma.order.findUniqueOrThrow({ where: { orderNumber: created.orderNumber } });
    await initiatePaymentForOrder(order.id, i % 2 === 0 ? 'OPAY' : 'MONNIFY');
    await ingestWebhook(i % 2 === 0 ? 'OPAY' : 'MONNIFY', {
      rawBody: JSON.stringify({ reference: `FDV-${order.orderNumber}-${i % 2 === 0 ? 'OPAY' : 'MONNIFY'}`, decision: 'success' }),
      headers: new Headers(),
    });
    if (i === 2) await prisma.order.update({ where: { id: order.id }, data: { status: 'PREPARING' } });
    console.log('created', order.orderNumber);
  }
}

main().finally(() => prisma.$disconnect());
