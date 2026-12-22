/**
 * A few paid and in-progress demo orders, so the dashboard and reports have
 * something to show. Local database only. Each run adds more.
 *
 * Run: npm run seed:demo-orders   (needs PAYMENTS_MOCK=1)
 */
import { requireLocalDatabase } from './load-env';
import { prisma } from '../src/lib/prisma';
import { createPendingOrder } from '../src/server/orders';
import { mockWebhook } from '../src/server/payments/mock';
import { ingestWebhook, initiatePaymentForOrder } from '../src/server/payments/service';
import { generatePickupSlots, type OpeningHours } from '../src/server/pickup';

requireLocalDatabase('The demo order seed');

async function main() {
  const product = (slug: string) =>
    prisma.product.findFirstOrThrow({ where: { slug }, include: { options: { include: { values: true } } } });
  const [juice, jollof, rice, chicken] = await Promise.all(
    ['fresh-orange-juice', 'jollof-rice', 'long-grain-rice-5kg', 'grilled-chicken'].map(product),
  );
  const grilled = chicken!.options[0]?.values.find((v) => v.label === 'Grilled');
  const loc = await prisma.pickupLocation.findFirstOrThrow({ where: { isActive: true } });
  const pickup = {
    pickupLocationId: loc.id,
    pickupSlot: generatePickupSlots(loc.openingHours as OpeningHours, loc)[0]!.value,
  };
  const delivery = { line1: '5 Example Road', city: 'Lagos', line2: '', area: 'Ikoyi', landmark: '' };
  const line = (p: { id: string }, quantity: number, optionValueIds: string[] = []) => ({ productId: p.id, quantity, optionValueIds });

  const carts = [
    { name: 'Ada Obi', items: [line(juice!, 2), line(jollof!, 1)], delivery },
    { name: 'Bode Alli', items: [line(rice!, 1)], pickup },
    { name: 'Chidi Nwosu', items: [line(chicken!, 2, grilled ? [grilled.id] : []), line(rice!, 2)], pickup },
  ];
  for (const [i, cart] of carts.entries()) {
    const kind = i % 2 === 0 ? 'OPAY' : 'MONNIFY';
    const order = await createPendingOrder({
      items: cart.items,
      method: 'ONLINE',
      customerName: cart.name,
      email: `${cart.name.split(' ')[0]!.toLowerCase()}@example.com`,
      phone: '+2348030000000',
      fulfillmentType: cart.delivery ? 'DELIVERY' : 'PICKUP',
      delivery: cart.delivery,
      pickup: cart.pickup,
    });
    const started = await initiatePaymentForOrder(order.id, kind);
    if (started.outcome === 'redirect') {
      await ingestWebhook(kind, mockWebhook({ reference: started.reference, decision: 'success' }));
    }
    console.log('created', order.orderNumber);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
