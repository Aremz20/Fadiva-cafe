/**
 * End-to-end payment smoke test against the local database.
 * Exercises: createPendingOrder → initiatePaymentForOrder → ingestWebhook
 * (mock success) → order transitions to RECEIVED + stock drawn down.
 *
 * Run: PAYMENTS_MOCK=1 npx tsx scripts/smoke-payment.ts
 */
import { prisma } from '../src/lib/prisma';
import { createPendingOrder } from '../src/server/orders';
import { initiatePaymentForOrder, ingestWebhook } from '../src/server/payments/service';

async function main() {
  const juice = await prisma.product.findFirstOrThrow({ where: { slug: 'watermelon-juice' } });
  const rice = await prisma.product.findFirstOrThrow({ where: { slug: 'long-grain-rice-5kg' } });
  const riceStockBefore = rice.stockOnHand;

  const order = await createPendingOrder({
    items: [
      { productId: juice.id, quantity: 2, optionValueIds: [] },
      { productId: rice.id, quantity: 1, optionValueIds: [] },
    ],
    customerName: 'Smoke Test',
    email: 'smoke@example.com',
    phone: '+2348030000000',
    fulfillmentType: 'DELIVERY',
    delivery: { line1: '1 Test St', city: 'Lagos', line2: '', area: '', landmark: '' },
  });
  console.log('order', order.orderNumber, 'total', order.totalKobo);

  const { checkoutUrl } = await initiatePaymentForOrder(
    (await prisma.order.findUniqueOrThrow({ where: { orderNumber: order.orderNumber } })).id,
    'OPAY',
  );
  console.log('checkoutUrl', checkoutUrl);
  const reference = `FDV-${order.orderNumber}-OPAY`;

  // First webhook delivery — success.
  const r1 = await ingestWebhook('OPAY', {
    rawBody: JSON.stringify({ reference, decision: 'success' }),
    headers: new Headers(),
  });
  console.log('webhook #1', r1);

  // Duplicate delivery — must be a no-op.
  const r2 = await ingestWebhook('OPAY', {
    rawBody: JSON.stringify({ reference, decision: 'success' }),
    headers: new Headers(),
  });
  console.log('webhook #2 (dupe)', r2);

  const finalOrder = await prisma.order.findUniqueOrThrow({
    where: { orderNumber: order.orderNumber },
    include: { transactions: true, statusEvents: true },
  });
  const riceAfter = await prisma.product.findUniqueOrThrow({ where: { id: rice.id } });

  const checks: [string, boolean][] = [
    ['order RECEIVED', finalOrder.status === 'RECEIVED'],
    ['paidAt set', finalOrder.paidAt != null],
    ['paymentMethod OPAY', finalOrder.paymentMethod === 'OPAY'],
    ['transaction PAID', finalOrder.transactions[0]?.status === 'PAID'],
    ['rice stock drawn down by 1', riceAfter.stockOnHand === riceStockBefore - 1],
    ['dupe webhook deduped', r2.body.deduped === true],
    ['single RECEIVED status event', finalOrder.statusEvents.filter((e) => e.status === 'RECEIVED').length === 1],
  ];
  let ok = true;
  for (const [name, pass] of checks) {
    console.log(pass ? '✅' : '❌', name);
    if (!pass) ok = false;
  }

  // cleanup
  await prisma.paymentWebhookEvent.deleteMany({});
  await prisma.paymentTransaction.deleteMany({ where: { orderId: finalOrder.id } });
  await prisma.inventoryLog.deleteMany({ where: { orderId: finalOrder.id } });
  await prisma.orderStatusEvent.deleteMany({ where: { orderId: finalOrder.id } });
  await prisma.orderItem.deleteMany({ where: { orderId: finalOrder.id } });
  await prisma.auditLog.deleteMany({});
  await prisma.order.delete({ where: { id: finalOrder.id } });
  await prisma.product.update({ where: { id: rice.id }, data: { stockOnHand: riceStockBefore } });

  console.log(ok ? '\nSMOKE PASS' : '\nSMOKE FAIL');
  process.exit(ok ? 0 : 1);
}

main().finally(() => prisma.$disconnect());
