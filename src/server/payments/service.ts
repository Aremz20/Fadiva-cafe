import 'server-only';
import { Prisma } from '@prisma/client';
import { env, isLivePayments } from '@/env';
import { prisma } from '@/lib/prisma';
import { notifyOrderConfirmed } from '@/server/notifications';
import { getPaymentProvider } from './registry';
import type { PaymentProviderKind, WebhookInput } from './types';
import { amountMatches, sha256Hex } from './util';

/**
 * Orchestration layer: the only place that mutates Order/PaymentTransaction in
 * response to payment events. Providers stay pure (HTTP + normalisation only).
 *
 * Invariants:
 *  - An order is marked paid ONLY via a server-side verify() confirmation, and
 *    ONLY when the confirmed amount matches the order total.
 *  - Webhook processing is idempotent: the same event delivered twice is a
 *    no-op after the first (PaymentWebhookEvent unique [provider, eventId]).
 */

const PAYMENT_ENV = isLivePayments ? 'LIVE' : 'SANDBOX';

export async function initiatePaymentForOrder(
  orderId: string,
  providerKind: PaymentProviderKind,
): Promise<{ checkoutUrl: string; transactionId: string }> {
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status !== 'PENDING_PAYMENT') {
    throw new Error(`Order ${order.orderNumber} is not awaiting payment (status ${order.status}).`);
  }

  const provider = getPaymentProvider(providerKind);
  if (!provider.isConfigured()) {
    throw new Error(
      `${providerKind} is not configured for PAYMENT_ENV=${env.PAYMENT_ENV}. See .env.example.`,
    );
  }

  // One reference per (order, provider) attempt. Re-using a pending row lets a
  // customer retry the same provider without spawning duplicates.
  const reference = `FDV-${order.orderNumber}-${providerKind}`.toUpperCase();

  const transaction = await prisma.paymentTransaction.upsert({
    where: { provider_providerReference: { provider: providerKind, providerReference: reference } },
    create: {
      orderId: order.id,
      provider: providerKind,
      environment: PAYMENT_ENV,
      status: 'INITIATED',
      providerReference: reference,
      amountKobo: order.totalKobo,
      currency: 'NGN',
    },
    update: { status: 'INITIATED', amountKobo: order.totalKobo },
  });

  const result = await provider.initiate({
    reference,
    orderNumber: order.orderNumber,
    amountKobo: order.totalKobo,
    currency: 'NGN',
    customer: {
      name: order.customerName,
      email: order.guestEmail ?? 'orders@fadiva.example',
      phone: order.guestPhone ?? order.deliveryPhone ?? undefined,
    },
    callbackUrl: `${env.NEXT_PUBLIC_APP_URL}/checkout/return?ref=${encodeURIComponent(reference)}`,
  });

  await prisma.paymentTransaction.update({
    where: { id: transaction.id },
    data: {
      status: 'PENDING',
      providerTransactionId: result.providerTransactionId,
      checkoutUrl: result.checkoutUrl,
      rawInitiateResponse: result.raw as Prisma.InputJsonValue,
    },
  });

  return { checkoutUrl: result.checkoutUrl, transactionId: transaction.id };
}

/** Result of trying to confirm a payment. */
export interface ConfirmResult {
  outcome: 'paid' | 'pending' | 'failed' | 'amount_mismatch' | 'not_found' | 'already_paid';
  orderNumber?: string;
}

/**
 * Server-side confirmation used by BOTH the browser-return page and webhooks.
 * Calls the provider's verify() (never trusts the caller), checks the amount,
 * and transitions the order at most once.
 */
export async function confirmPaymentByReference(
  providerKind: PaymentProviderKind,
  reference: string,
): Promise<ConfirmResult> {
  const transaction = await prisma.paymentTransaction.findUnique({
    where: { provider_providerReference: { provider: providerKind, providerReference: reference } },
    include: { order: true },
  });
  if (!transaction) return { outcome: 'not_found' };
  if (transaction.status === 'PAID' || transaction.order.status !== 'PENDING_PAYMENT') {
    return { outcome: 'already_paid', orderNumber: transaction.order.orderNumber };
  }

  const provider = getPaymentProvider(providerKind);
  // Prefer the provider transaction id where present (Monnify v2 verify needs it).
  const verifyKey = transaction.providerTransactionId ?? reference;
  const verification = await provider.verify(verifyKey);

  await prisma.paymentTransaction.update({
    where: { id: transaction.id },
    data: {
      amountPaidKobo: verification.amountPaidKobo,
      providerTransactionId: verification.providerTransactionId ?? transaction.providerTransactionId,
      rawVerifyResponse: verification.raw as Prisma.InputJsonValue,
    },
  });

  if (verification.status === 'PENDING') return { outcome: 'pending', orderNumber: transaction.order.orderNumber };

  if (verification.status !== 'PAID') {
    await prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: { status: verification.status === 'ABANDONED' ? 'ABANDONED' : 'FAILED' },
    });
    return { outcome: 'failed', orderNumber: transaction.order.orderNumber };
  }

  // PAID — guard the amount before crediting.
  if (!amountMatches(transaction.amountKobo, verification.amountPaidKobo)) {
    await prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: { status: 'FAILED' },
    });
    // eslint-disable-next-line no-console
    console.error(
      `[payments] AMOUNT MISMATCH on ${reference}: expected ${transaction.amountKobo}, paid ${verification.amountPaidKobo}`,
    );
    return { outcome: 'amount_mismatch', orderNumber: transaction.order.orderNumber };
  }

  const applied = await markOrderPaid(transaction.id, transaction.orderId, providerKind);
  return {
    outcome: applied ? 'paid' : 'already_paid',
    orderNumber: transaction.order.orderNumber,
  };
}

/**
 * Atomically flip a PENDING_PAYMENT order to RECEIVED exactly once, draw down
 * tracked stock, and fire the confirmation notification. Returns false if
 * another call already did it.
 */
async function markOrderPaid(
  transactionId: string,
  orderId: string,
  providerKind: PaymentProviderKind,
): Promise<boolean> {
  const didApply = await prisma.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: { id: orderId, status: 'PENDING_PAYMENT' },
      data: { status: 'RECEIVED', paidAt: new Date(), paymentMethod: providerKind },
    });
    if (updated.count === 0) return false;

    await tx.paymentTransaction.update({ where: { id: transactionId }, data: { status: 'PAID' } });
    await tx.orderStatusEvent.create({
      data: { orderId, status: 'RECEIVED', note: `Payment confirmed via ${providerKind}` },
    });

    // Draw down inventory for supermarket items that track stock.
    const items = await tx.orderItem.findMany({
      where: { orderId, section: 'SUPERMARKET', productId: { not: null } },
      select: { productId: true, quantity: true, nameSnapshot: true },
    });
    for (const item of items) {
      if (!item.productId) continue;
      const product = await tx.product.findUnique({
        where: { id: item.productId },
        select: { trackInventory: true, stockOnHand: true },
      });
      if (!product?.trackInventory) continue;
      const resulting = product.stockOnHand - item.quantity;
      await tx.product.update({
        where: { id: item.productId },
        data: { stockOnHand: resulting },
      });
      await tx.inventoryLog.create({
        data: {
          productId: item.productId,
          change: -item.quantity,
          reason: 'SALE',
          resultingStock: resulting,
          orderId,
          note: `Order ${orderId}`,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        action: 'payment.confirmed',
        entity: 'Order',
        entityId: orderId,
        meta: { provider: providerKind, transactionId },
      },
    });
    return true;
  });

  if (didApply) {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (order) {
      await notifyOrderConfirmed({
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        email: order.guestEmail,
        phone: order.guestPhone ?? order.deliveryPhone,
        totalKobo: order.totalKobo,
        fulfillmentType: order.fulfillmentType,
      });
    }
  }
  return didApply;
}

/**
 * Ingest a raw webhook. Verifies signature, records the event once
 * (idempotent), then defers to confirmPaymentByReference for the actual state
 * change. Returns an HTTP-friendly summary.
 */
export async function ingestWebhook(
  providerKind: PaymentProviderKind,
  input: WebhookInput,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const provider = getPaymentProvider(providerKind);
  const parsed = await provider.handleWebhook(input);

  // Persist the raw event for audit regardless of validity. The unique
  // [provider, eventId] index is the idempotency guard; check first to avoid a
  // noisy constraint-violation log on the (expected) duplicate deliveries.
  const payloadHash = sha256Hex(input.rawBody);
  let firstDelivery = true;
  const existing = await prisma.paymentWebhookEvent.findUnique({
    where: { provider_eventId: { provider: providerKind, eventId: parsed.eventId } },
    select: { id: true },
  });
  if (existing) {
    firstDelivery = false;
  } else {
    try {
      await prisma.paymentWebhookEvent.create({
        data: {
          provider: providerKind,
          eventId: parsed.eventId,
          payloadHash,
          signatureValid: parsed.signatureValid,
          rawPayload: parsed.raw as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      // Lost the race with a concurrent delivery — treat as duplicate.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        firstDelivery = false;
      } else {
        throw err;
      }
    }
  }

  if (!parsed.signatureValid) {
    return { status: 401, body: { ok: false, reason: 'invalid signature' } };
  }
  if (!firstDelivery) {
    return { status: 200, body: { ok: true, deduped: true } };
  }
  if (!parsed.reference) {
    return { status: 202, body: { ok: true, note: 'no reference in payload' } };
  }

  const result = await confirmPaymentByReference(providerKind, parsed.reference);

  await prisma.paymentWebhookEvent
    .updateMany({
      where: { provider: providerKind, eventId: parsed.eventId },
      data: { processedAt: new Date() },
    })
    .catch(() => undefined);

  return { status: 200, body: { ok: true, outcome: result.outcome } };
}

export { PAYMENT_ENV };
