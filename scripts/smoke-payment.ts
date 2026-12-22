/**
 * End-to-end payment smoke test against your LOCAL database, for BOTH providers,
 * using the mock provider (PAYMENTS_MOCK=1). It creates its own orders and
 * removes exactly those afterwards.
 *
 * Run: npm run smoke:payment
 */
import { requireLocalDatabase } from './load-env';
import type { PaymentProviderKind } from '../src/server/payments/types';
import { paymentsMockEnabled } from '../src/env';
import { prisma } from '../src/lib/prisma';
import { createPendingOrder } from '../src/server/orders';
import { mockWebhook } from '../src/server/payments/mock';
import { confirmPaymentByReference, ingestWebhook, initiatePaymentForOrder } from '../src/server/payments/service';
import { generatePickupSlots, type OpeningHours } from '../src/server/pickup';

requireLocalDatabase('The payment smoke test');

let failures = 0;
const orderIds: string[] = [];
function check(name: string, pass: boolean) {
  console.log(pass ? '✅' : '❌', name);
  if (!pass) failures++;
}

async function placeOrder(slugs: [slug: string, quantity: number][]) {
  const loc = await prisma.pickupLocation.findFirstOrThrow({ where: { isActive: true } });
  const slots = generatePickupSlots(loc.openingHours as OpeningHours, loc);
  const items = await Promise.all(
    slugs.map(async ([slug, quantity]) => ({
      productId: (await prisma.product.findFirstOrThrow({ where: { slug } })).id,
      quantity,
      optionValueIds: [],
    })),
  );
  const order = await createPendingOrder({
    items,
    method: 'ONLINE',
    customerName: 'Smoke Test',
    email: 'smoke@example.com',
    phone: '+2348030000000',
    fulfillmentType: 'PICKUP',
    pickup: { pickupLocationId: loc.id, pickupSlot: slots[0]!.value },
  });
  orderIds.push(order.id);
  return order;
}

async function start(orderId: string, kind: PaymentProviderKind) {
  const result = await initiatePaymentForOrder(orderId, kind);
  if (result.outcome !== 'redirect') throw new Error('expected a checkout link');
  return result;
}
const rice = () => prisma.product.findFirstOrThrow({ where: { slug: 'long-grain-rice-5kg' } });

async function runProvider(kind: PaymentProviderKind) {
  console.log(`\n── ${kind} ──`);
  const before = await rice();
  const order = await placeOrder([['watermelon-juice', 2], ['long-grain-rice-5kg', 1]]);
  check(`${kind} unpaid order holds stock`, (await rice()).stockReserved === before.stockReserved + 1);

  const { checkoutUrl, reference } = await start(order.id, kind);
  check(`${kind} checkout link issued`, checkoutUrl.includes('/checkout/'));
  check(`${kind} pressing pay twice re-uses the link`, (await start(order.id, kind)).reference === reference);

  const paid = mockWebhook({ reference, decision: 'success' });
  check(`${kind} webhook marks it paid`, (await ingestWebhook(kind, paid)).body.outcome === 'paid');
  check(`${kind} same webhook again is ignored`, (await ingestWebhook(kind, paid)).body.deduped === true);
  check(`${kind} return page sees it paid`, (await confirmPaymentByReference(kind, reference)).outcome === 'already_paid');
  check(`${kind} paying again is refused`, (await initiatePaymentForOrder(order.id, kind)).outcome === 'already_paid');

  const final = await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    include: { transactions: true, statusEvents: true },
  });
  const after = await rice();
  check(`${kind} order RECEIVED with paidAt`, final.status === 'RECEIVED' && final.paidAt != null);
  check(`${kind} one PAID transaction for the full amount`, final.transactions.length === 1 && final.transactions[0]!.amountPaidKobo === order.totalKobo);
  check(`${kind} stock taken exactly once`, after.stockOnHand === before.stockOnHand - 1 && after.stockReserved === before.stockReserved);
  check(`${kind} one RECEIVED event`, final.statusEvents.filter((e) => e.status === 'RECEIVED').length === 1);
}

async function runRejections() {
  console.log('\n── things that must not work ──');
  const order = await placeOrder([['watermelon-juice', 1]]);
  const { reference } = await start(order.id, 'OPAY');

  const forged = mockWebhook({ reference, decision: 'success' });
  const res = await ingestWebhook('OPAY', { ...forged, headers: new Headers() });
  check('unsigned webhook is refused', res.status === 401);
  check('…and does not block the real one later', (await prisma.paymentWebhookEvent.count({ where: { rawPayload: { path: ['reference'], equals: reference } } })) === 0);

  const short = await ingestWebhook('OPAY', mockWebhook({ reference, decision: 'underpay' }));
  check('wrong amount is not credited', short.body.outcome === 'amount_mismatch');
  const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { transactions: true } });
  check('order stays unpaid', after.status === 'PENDING_PAYMENT' && after.paidAt === null);
  check('mismatch is recorded and flagged for staff', after.transactions[0]?.status === 'AMOUNT_MISMATCH' && after.attentionReason != null);
}

async function cleanup() {
  const transactions = await prisma.paymentTransaction.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } });
  const lines = await prisma.orderItem.findMany({ where: { orderId: { in: orderIds }, productId: { not: null } } });
  for (const l of lines) {
    await prisma.product.update({
      where: { id: l.productId! },
      data: { stockOnHand: { increment: l.stockDeducted }, stockReserved: { decrement: l.stockReserved } },
    });
  }
  await prisma.paymentWebhookEvent.deleteMany({ where: { transactionId: { in: transactions.map((t) => t.id) } } });
  await prisma.inventoryLog.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.auditLog.deleteMany({ where: { entityId: { in: orderIds } } });
  await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
}

async function main() {
  if (!paymentsMockEnabled) throw new Error('Set PAYMENTS_MOCK=1 to run this test.');
  try {
    await runProvider('OPAY');
    await runProvider('MONNIFY');
    await runRejections();
  } finally {
    await cleanup();
  }
  console.log(failures === 0 ? '\nSMOKE PASS' : `\nSMOKE FAIL (${failures})`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
