import { describe, expect, it, vi } from 'vitest';
import { transitionOrder } from '@/server/order-lifecycle';
import { expireOverdueOrders } from '@/server/maintenance';
import { mockWebhook } from '@/server/payments/mock';
import { getPaymentProvider } from '@/server/payments/registry';
import { confirmPaymentByReference, ingestWebhook, initiatePaymentForOrder, recordManualPayment, reconcilePendingPayments } from '@/server/payments/service';
import type { WebhookParseResult } from '@/server/payments/types';
import { confirmWhatsappOrder } from '@/server/orders';
import { decide, line, orderRow, paidOrder, placeOnline, placeWhatsapp, prisma, product, settled, startPayment, stockOf, user } from './fixtures';

describe('crediting a payment', () => {
  it('happens once, whatever arrives and however often', async () => {
    const p = await product('SUPERMARKET', { stock: 5 });
    const order = await placeOnline([line(p, 2)]);
    const { reference } = await startPayment(order.id);
    await decide(reference, 'pending');
    await prisma.paymentWebhookEvent.create({
      data: { provider: 'OPAY', eventId: 'paid', payloadHash: 'x', signatureValid: true, rawPayload: { reference, decision: 'success' } },
    });

    // Webhook retries, the customer's return page and the reconcile job, all at once.
    const results = await Promise.all(Array.from({ length: 8 }, () => confirmPaymentByReference('OPAY', reference)));
    expect(results.filter((r) => r.outcome === 'paid')).toHaveLength(1);
    expect(results.filter((r) => r.outcome === 'already_paid')).toHaveLength(7);

    const saved = await orderRow(order.id);
    expect(saved.statusEvents.filter((e) => e.status === 'RECEIVED')).toHaveLength(1);
    expect(saved.attentionReason).toBeNull();
    expect(await stockOf(p.id)).toEqual({ onHand: 3, held: 0 });
  });

  it('needs the provider to say so: failed and abandoned payments leave the order unpaid', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    for (const [decision, status] of [['fail', 'FAILED'], ['abandon', 'ABANDONED']] as const) {
      const { reference } = await startPayment(order.id);
      expect((await decide(reference, decision)).body.outcome).toBe('failed');
      const tx = await prisma.paymentTransaction.findFirstOrThrow({ where: { providerReference: reference } });
      expect(tx.status).toBe(status);
    }
    expect(await orderRow(order.id)).toMatchObject({ status: 'PENDING_PAYMENT', paidAt: null });
  });

  it('refuses the wrong amount, records it and flags the order', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    expect((await decide(reference, 'underpay')).body.outcome).toBe('amount_mismatch');
    const saved = await orderRow(order.id);
    expect(saved).toMatchObject({ status: 'PENDING_PAYMENT', paidAt: null });
    expect(saved.transactions[0]).toMatchObject({ status: 'AMOUNT_MISMATCH', amountPaidKobo: order.totalKobo - 5000 });
    expect(saved.attentionReason).toMatch(/amount paid does not match/);
  });

  it.each([
    ['another currency', { currency: 'USD' }],
    ['another payment', { reference: 'SOMEONE-ELSES' }],
  ])('refuses a payment in %s', async (_label, wrong) => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    vi.spyOn(getPaymentProvider('OPAY'), 'verify').mockResolvedValue({
      status: 'PAID', reference, amountPaidKobo: order.totalKobo, currency: 'NGN', providerTransactionId: null, raw: {}, ...wrong,
    });
    expect((await confirmPaymentByReference('OPAY', reference)).outcome).toBe('amount_mismatch');
    expect((await orderRow(order.id)).paidAt).toBeNull();
  });

  it('never counts a sandbox payment while live', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    await prisma.paymentTransaction.updateMany({ data: { environment: 'LIVE' } });
    expect((await decide(reference, 'success')).body.outcome).toBe('not_found');
    expect((await orderRow(order.id)).paidAt).toBeNull();
  });
});

describe('a declined card', () => {
  it('gets a fresh payment page, and is still credited if it was charged after all', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const first = await startPayment(order.id, 'MONNIFY');
    const answer = { reference: first.reference, currency: 'NGN', providerTransactionId: 'MNFY|1', raw: {} };
    const verify = vi.spyOn(getPaymentProvider('MONNIFY'), 'verify');

    verify.mockResolvedValueOnce({ ...answer, status: 'PENDING', amountPaidKobo: 0 });
    expect((await startPayment(order.id, 'MONNIFY')).reference).toBe(first.reference); // nothing tried yet: same page

    verify.mockResolvedValueOnce({ ...answer, status: 'PENDING', amountPaidKobo: 0, checkoutSpent: true });
    const second = await startPayment(order.id, 'MONNIFY');
    expect(second.reference).not.toBe(first.reference);

    verify.mockResolvedValueOnce({ ...answer, status: 'PAID', amountPaidKobo: order.totalKobo });
    expect((await confirmPaymentByReference('MONNIFY', first.reference)).outcome).toBe('paid');
  });
});

describe('refund notices', () => {
  // Monnify sends only its own reference with these.
  const notice = (over: Partial<WebhookParseResult>): WebhookParseResult => ({
    providerTransactionId: null, signatureValid: true, eventId: `e-${Math.random()}`, reference: null, status: 'REVERSED', amountPaidKobo: null, raw: {}, ...over,
  });

  it('find their order by the provider reference and tell staff', async () => {
    for (const [over, message] of [
      [{}, /sent a refund notice/],
      [{ status: 'FAILED', refundFailed: true }, /could not complete a refund/],
    ] as const) {
      const order = await paidOrder([line(await product('CAFE'))]);
      const { providerTransactionId } = (await orderRow(order.id)).transactions[0]!;
      vi.spyOn(getPaymentProvider('OPAY'), 'handleWebhook').mockResolvedValueOnce(notice({ providerTransactionId, ...over }));
      expect((await ingestWebhook('OPAY', mockWebhook({ reference: 'unused', decision: 'x' }))).status).toBe(200);
      expect((await orderRow(order.id)).attentionReason).toMatch(message);
    }
  });
});

describe('webhooks', () => {
  it('are retried after a failure, and the retry completes the order', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    const webhook = mockWebhook({ reference, decision: 'success' });

    vi.spyOn(getPaymentProvider('OPAY'), 'verify').mockRejectedValueOnce(new Error('OPay is down'));
    await expect(ingestWebhook('OPAY', webhook)).rejects.toThrow('OPay is down');
    const event = await prisma.paymentWebhookEvent.findFirstOrThrow();
    expect(event).toMatchObject({ processedAt: null, attempts: 1, lastError: 'OPay is down' });

    expect((await ingestWebhook('OPAY', webhook)).body).toMatchObject({ outcome: 'paid' });
    expect((await ingestWebhook('OPAY', webhook)).body).toMatchObject({ deduped: true });
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
  });

  it('answer 500 over HTTP when processing fails, so the provider sends them again', async () => {
    const { POST } = await import('@/app/api/payments/[provider]/webhook/route');
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    const { rawBody, headers } = mockWebhook({ reference, decision: 'success' });
    const send = () =>
      POST(new Request('http://localhost/x', { method: 'POST', body: rawBody, headers }), { params: Promise.resolve({ provider: 'opay' }) });

    vi.spyOn(getPaymentProvider('OPAY'), 'verify').mockRejectedValueOnce(new Error('timeout'));
    expect((await send()).status).toBe(500);
    expect((await send()).status).toBe(200);
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
  });

  it('ask for a retry when the webhook says paid but the API still says pending', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    const webhook = mockWebhook({ reference, decision: 'success' });
    vi.spyOn(getPaymentProvider('OPAY'), 'verify').mockResolvedValueOnce({
      status: 'PENDING', reference, amountPaidKobo: null, currency: 'NGN', providerTransactionId: null, raw: {},
    });
    expect((await ingestWebhook('OPAY', webhook)).status).toBe(503);
    expect((await ingestWebhook('OPAY', webhook)).body).toMatchObject({ outcome: 'paid' });
  });

  it('with a bad signature are refused, and cannot block the genuine one', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    const genuine = mockWebhook({ reference, decision: 'success' });
    const forged = { ...genuine, headers: new Headers({ 'x-fadiva-mock-signature': 'ab'.repeat(32) }) };

    expect((await ingestWebhook('OPAY', forged)).status).toBe(401);
    expect(await prisma.paymentWebhookEvent.count()).toBe(0);
    expect((await orderRow(order.id)).paidAt).toBeNull();
    expect((await ingestWebhook('OPAY', genuine)).body).toMatchObject({ outcome: 'paid' });
  });
});

describe('starting a payment', () => {
  it('re-uses the open checkout instead of starting a second charge', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const first = await startPayment(order.id);
    expect(await startPayment(order.id)).toEqual(first);
  });

  it('opens one attempt when the button is pressed several times at once', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { failed } = await settled(Array.from({ length: 6 }, () => startPayment(order.id)));
    for (const e of failed) expect(e.message).toMatch(/already being opened/);
    expect(await prisma.paymentTransaction.count({ where: { orderId: order.id } })).toBe(1);
  });

  it('uses a new reference after a failed attempt, because providers refuse repeats', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const first = await startPayment(order.id);
    await decide(first.reference, 'fail');
    const second = await startPayment(order.id);
    expect(second.reference).not.toBe(first.reference);
    await decide(second.reference, 'success');
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
  });

  it('notices that an earlier attempt was paid before charging again', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id, 'OPAY');
    await prisma.paymentWebhookEvent.create({
      data: { provider: 'OPAY', eventId: 'lost', payloadHash: 'x', signatureValid: true, rawPayload: { reference, decision: 'success' } },
    });
    expect(await initiatePaymentForOrder(order.id, 'MONNIFY')).toEqual({ outcome: 'already_paid' });
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
    expect(await prisma.paymentTransaction.count()).toBe(1);
  });

  it('records a failed attempt when the provider cannot be reached', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    vi.spyOn(getPaymentProvider('OPAY'), 'initiate').mockRejectedValueOnce(new Error('network down'));
    await expect(startPayment(order.id)).rejects.toThrow('network down');
    expect((await orderRow(order.id)).transactions[0]).toMatchObject({ status: 'FAILED', note: 'network down' });
    await expect(startPayment(order.id)).resolves.toBeTruthy();
  });
});

describe('money that arrives at the wrong moment', () => {
  it('second payment for a paid order: kept visible and marked for refund', async () => {
    const p = await product('SUPERMARKET', { stock: 5 });
    const order = await placeOnline([line(p)]);
    const a = await startPayment(order.id, 'OPAY');
    const b = await startPayment(order.id, 'MONNIFY');
    await decide(a.reference, 'success', 'OPAY');
    expect((await decide(b.reference, 'success', 'MONNIFY')).body.outcome).toBe('refund_due');

    const saved = await orderRow(order.id);
    expect(saved.paymentMethod).toBe('OPAY');
    expect(saved.transactions.find((t) => t.provider === 'MONNIFY')).toMatchObject({ status: 'REFUND_REQUESTED', creditedAt: null });
    expect(saved.attentionReason).toMatch(/charged twice/);
    expect(await stockOf(p.id)).toEqual({ onHand: 4, held: 0 });
  });

  it('after cancellation: the order stays cancelled and a refund is due', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    await transitionOrder({ orderId: order.id, to: 'CANCELLED', actorId: (await user('ADMIN')).id });
    expect((await decide(reference, 'success')).body.outcome).toBe('refund_due');
    const saved = await orderRow(order.id);
    expect(saved.status).toBe('CANCELLED');
    expect(saved.attentionReason).toMatch(/after the order was cancelled/);
  });

  it('after expiry: the order comes back to life', async () => {
    const p = await product('SUPERMARKET', { stock: 1 });
    const order = await placeOnline([line(p)]);
    const { reference } = await startPayment(order.id);
    await expireOverdueOrders(new Date(Date.now() + 4 * 3600_000));
    expect((await orderRow(order.id)).status).toBe('EXPIRED');
    expect((await decide(reference, 'success')).body.outcome).toBe('paid');
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
    expect(await stockOf(p.id)).toEqual({ onHand: 0, held: 0 });
  });

  it('after expiry, when someone else is holding the last unit: paid, but flagged, and never oversold', async () => {
    const p = await product('SUPERMARKET', { stock: 1 });
    const late = await placeOnline([line(p)]);
    const { reference } = await startPayment(late.id);
    await expireOverdueOrders(new Date(Date.now() + 4 * 3600_000));
    const other = await placeOnline([line(p)]);
    await decide(reference, 'success');

    const saved = await orderRow(late.id);
    expect(saved.status).toBe('RECEIVED');
    expect(saved.attentionReason).toMatch(/stock is short/);
    expect(await stockOf(p.id)).toEqual({ onHand: 1, held: 1 });
    const paid = await startPayment(other.id);
    await decide(paid.reference, 'success');
    expect(await stockOf(p.id)).toEqual({ onHand: 0, held: 0 });
  });
});

describe('reconciliation', () => {
  it('finds a payment whose webhook never came', async () => {
    const order = await placeOnline([line(await product('CAFE'))]);
    const { reference } = await startPayment(order.id);
    await prisma.paymentWebhookEvent.create({
      data: { provider: 'OPAY', eventId: 'lost', payloadHash: 'x', signatureValid: true, rawPayload: { reference, decision: 'success' } },
    });
    expect((await reconcilePendingPayments()).checked).toBe(0); // too fresh to worry about
    await prisma.$executeRaw`UPDATE "PaymentTransaction" SET "updatedAt" = now() - interval '10 minutes'`;
    expect(await reconcilePendingPayments()).toMatchObject({ checked: 1, paid: 1, errors: 0 });
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
  });

  it('is only reachable with the cron secret', async () => {
    const { GET } = await import('@/app/api/cron/maintenance/route');
    const call = (authorization?: string) => GET(new Request('http://localhost/x', { headers: authorization ? { authorization } : {} }));
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
    expect((await call('Bearer cron-secret-for-tests-only')).status).toBe(200);
  });
});

describe('bank transfers recorded by an administrator', () => {
  async function confirmed() {
    const admin = await user('ADMIN');
    const order = await placeWhatsapp([line(await product('CAFE'))]);
    const { totalKobo } = await confirmWhatsappOrder({ orderId: order.id, quantities: {}, deliveryFeeKobo: 0, discountKobo: 0 }, admin.id);
    return { admin, order, totalKobo };
  }

  it('are off until the owner turns them on', async () => {
    const { admin, order, totalKobo } = await confirmed();
    await expect(recordManualPayment({ orderId: order.id, amountKobo: totalKobo, bankReference: 'TRF-1' }, admin.id)).rejects.toThrow(/switched off/);
    expect((await orderRow(order.id)).paidAt).toBeNull();
  });

  it('need the exact amount and a bank reference that was not used before', async () => {
    await prisma.settings.updateMany({ data: { manualPaymentsEnabled: true } });
    const a = await confirmed();
    const pay = (orderId: string, amountKobo: number) => recordManualPayment({ orderId, amountKobo, bankReference: 'trf-9' }, a.admin.id);
    await expect(pay(a.order.id, a.totalKobo - 1)).rejects.toThrow(/match the order total/);
    await pay(a.order.id, a.totalKobo);
    expect(await orderRow(a.order.id)).toMatchObject({ status: 'RECEIVED', paymentMethod: 'MANUAL' });

    const b = await confirmed();
    await expect(pay(b.order.id, b.totalKobo)).rejects.toThrow(/already been used/);
    expect((await orderRow(b.order.id)).paidAt).toBeNull();
  });

  it('can still be recorded after the order expired overnight', async () => {
    await prisma.settings.updateMany({ data: { manualPaymentsEnabled: true } });
    const { admin, order, totalKobo } = await confirmed();
    await prisma.order.update({ where: { id: order.id }, data: { status: 'EXPIRED' } });
    await recordManualPayment({ orderId: order.id, amountKobo: totalKobo, bankReference: 'TRF-LATE' }, admin.id);
    expect((await orderRow(order.id)).status).toBe('RECEIVED');
  });

  it('do not work for online orders or before an attendant has confirmed', async () => {
    await prisma.settings.updateMany({ data: { manualPaymentsEnabled: true } });
    const admin = await user('ADMIN');
    const online = await placeOnline([line(await product('CAFE'))]);
    const waiting = await placeWhatsapp([line(await product('CAFE'))]);
    for (const o of [online, waiting]) {
      await expect(recordManualPayment({ orderId: o.id, amountKobo: o.totalKobo, bankReference: `R-${o.id}` }, admin.id)).rejects.toThrow(/Only a confirmed WhatsApp order/);
    }
  });
});

it('paying records a receipt attempt for the customer', async () => {
  const order = await paidOrder([line(await product('CAFE'))]);
  const log = await prisma.notificationLog.findFirstOrThrow({ where: { orderId: order.id, kind: 'order.paid' } });
  expect(log).toMatchObject({ channel: 'email', recipient: 'ada@example.com', status: 'SKIPPED' });
});
