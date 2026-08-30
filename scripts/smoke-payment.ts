/**
 * End-to-end payment smoke test against the local database, for BOTH providers.
 * Exercises: createPendingOrder → initiatePaymentForOrder → ingestWebhook
 * (mock success + a duplicate) → order transitions to RECEIVED exactly once +
 * supermarket stock drawn down + amount-mismatch rejection.
 *
 * Run: npm run smoke:payment
 */
import type { PaymentProviderKind } from '../src/server/payments/types';
import { prisma } from '../src/lib/prisma';
import { createPendingOrder } from '../src/server/orders';
import { initiatePaymentForOrder, ingestWebhook, confirmPaymentByReference } from '../src/server/payments/service';

let failures = 0;
function check(name: string, pass: boolean) {
  console.log(pass ? '✅' : '❌', name);
  if (!pass) failures++;
}

async function runProvider(kind: PaymentProviderKind) {
  console.log(`\n── ${kind} ──`);
  const juice = await prisma.product.findFirstOrThrow({ where: { slug: 'watermelon-juice' } });
  const rice = await prisma.product.findFirstOrThrow({ where: { slug: 'long-grain-rice-5kg' } });
  const riceBefore = rice.stockOnHand;

  const created = await createPendingOrder({
    items: [
      { productId: juice.id, quantity: 2, optionValueIds: [] },
      { productId: rice.id, quantity: 1, optionValueIds: [] },
    ],
    customerName: 'Smoke Test',
    email: 'smoke@example.com',
    phone: '+2348030000000',
    fulfillmentType: 'PICKUP',
    pickup: await firstPickupSlot(),
  });
  const order = await prisma.order.findUniqueOrThrow({ where: { orderNumber: created.orderNumber } });

  const { checkoutUrl } = await initiatePaymentForOrder(order.id, kind);
  check(`${kind} checkoutUrl issued`, checkoutUrl.includes('/checkout/'));
  const reference = `FDV-${order.orderNumber}-${kind}`;

  const r1 = await ingestWebhook(kind, {
    rawBody: JSON.stringify({ reference, decision: 'success' }),
    headers: new Headers(),
  });
  check(`${kind} webhook#1 outcome=paid`, r1.body.outcome === 'paid');

  const r2 = await ingestWebhook(kind, {
    rawBody: JSON.stringify({ reference, decision: 'success' }),
    headers: new Headers(),
  });
  check(`${kind} webhook#2 deduped`, r2.body.deduped === true);

  // Idempotent re-confirm via the return-page path.
  const again = await confirmPaymentByReference(kind, reference);
  check(`${kind} re-confirm is already_paid`, again.outcome === 'already_paid');

  const finalOrder = await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    include: { transactions: true, statusEvents: true },
  });
  const riceAfter = await prisma.product.findUniqueOrThrow({ where: { id: rice.id } });

  check(`${kind} order RECEIVED`, finalOrder.status === 'RECEIVED');
  check(`${kind} paidAt set`, finalOrder.paidAt != null);
  check(`${kind} paymentMethod=${kind}`, finalOrder.paymentMethod === kind);
  check(`${kind} transaction PAID`, finalOrder.transactions[0]?.status === 'PAID');
  check(`${kind} amountPaid recorded`, finalOrder.transactions[0]?.amountPaidKobo === order.totalKobo);
  check(`${kind} rice stock -1`, riceAfter.stockOnHand === riceBefore - 1);
  check(
    `${kind} exactly one RECEIVED event`,
    finalOrder.statusEvents.filter((e) => e.status === 'RECEIVED').length === 1,
  );

  await cleanup(order.id, rice.id, riceBefore);
}

async function runAmountMismatch() {
  console.log('\n── amount tamper ──');
  const juice = await prisma.product.findFirstOrThrow({ where: { slug: 'watermelon-juice' } });
  const created = await createPendingOrder({
    items: [{ productId: juice.id, quantity: 1, optionValueIds: [] }],
    customerName: 'Tamper',
    email: 't@example.com',
    phone: '+2348030000000',
    fulfillmentType: 'PICKUP',
    pickup: await firstPickupSlot(),
  });
  const order = await prisma.order.findUniqueOrThrow({ where: { orderNumber: created.orderNumber } });
  await initiatePaymentForOrder(order.id, 'OPAY');
  const reference = `FDV-${order.orderNumber}-OPAY`;

  // Provider reports PAID but for less than we asked — must be rejected.
  const r = await ingestWebhook('OPAY', {
    rawBody: JSON.stringify({ reference, decision: 'underpay' }),
    headers: new Headers(),
  });
  check('amount mismatch blocks payment', r.body.outcome === 'amount_mismatch');
  const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  check('order stays PENDING_PAYMENT on mismatch', after.status === 'PENDING_PAYMENT');

  await cleanup(order.id);
}

async function firstPickupSlot() {
  const { generatePickupSlots } = await import('../src/server/pickup');
  const loc = await prisma.pickupLocation.findFirstOrThrow({ where: { isActive: true } });
  const slots = generatePickupSlots(loc.openingHours as never, {
    leadTimeMinutes: loc.leadTimeMinutes,
    slotIntervalMinutes: loc.slotIntervalMinutes,
    days: 5,
  });
  return { pickupLocationId: loc.id, pickupSlot: slots[0]!.value };
}

async function cleanup(orderId: string, riceId?: string, riceStock?: number) {
  await prisma.paymentWebhookEvent.deleteMany({});
  await prisma.paymentTransaction.deleteMany({ where: { orderId } });
  await prisma.inventoryLog.deleteMany({ where: { orderId } });
  await prisma.orderStatusEvent.deleteMany({ where: { orderId } });
  await prisma.orderItem.deleteMany({ where: { orderId } });
  await prisma.auditLog.deleteMany({});
  await prisma.order.delete({ where: { id: orderId } });
  if (riceId && riceStock != null) {
    await prisma.product.update({ where: { id: riceId }, data: { stockOnHand: riceStock } });
  }
}

async function main() {
  await runProvider('OPAY');
  await runProvider('MONNIFY');
  await runAmountMismatch();
  console.log(failures === 0 ? '\nSMOKE PASS' : `\nSMOKE FAIL (${failures})`);
  process.exit(failures === 0 ? 0 : 1);
}

main().finally(() => prisma.$disconnect());
