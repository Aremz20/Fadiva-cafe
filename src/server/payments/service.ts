import 'server-only';
import { Prisma, type PaymentStatus } from '@prisma/client';
import { env, isLivePayments } from '@/env';
import { randomCode } from '@/lib/ids';
import { prisma } from '@/lib/prisma';
import { notifyOrderPaid } from '@/server/notifications';
import { applyVerifiedPayment, flagAttention, lockOrder, paymentWindowExpiry, TransitionError } from '@/server/order-lifecycle';
import { getPaymentProvider } from './registry';
import type { PaymentProviderKind, VerifyPaymentResult, WebhookInput } from './types';
import { amountMatches, sha256Hex } from './util';

/**
 * Orchestration layer: the only place that mutates Order/PaymentTransaction in
 * response to payment events. Providers stay pure (HTTP + normalisation only).
 *
 * Invariants:
 *  - An order is marked paid ONLY after a server-side verify(), and ONLY when
 *    the reference, currency and exact amount all match what we asked for.
 *    (The single exception is recordManualPayment, which is admin-only, off by
 *    default and limited to attendant-confirmed WhatsApp orders.)
 *  - Processing is idempotent: any event may arrive any number of times.
 *  - Money that arrives is never hidden. If it can't be credited, the order is
 *    flagged for a person.
 */
export const PAYMENT_ENV = isLivePayments ? 'LIVE' : 'SANDBOX';

const OPEN: PaymentStatus[] = ['INITIATED', 'PENDING'];
/** Statuses where verify() may still change the outcome. */
const UNSETTLED: PaymentStatus[] = ['INITIATED', 'PENDING', 'FAILED', 'ABANDONED'];

/** Re-use a checkout link this fresh rather than starting another attempt (OPay links live 30 min). */
const REUSE_CHECKOUT_MS = 25 * 60_000;
/** An attempt with no link yet is still being opened by another request. */
const OPENING_GRACE_MS = 30_000;

/** Safe to show to a customer as-is. */
export class PaymentUserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentUserError';
  }
}

/** Unique per attempt: providers refuse a reference they have seen before. */
export function newPaymentReference(orderNumber: string, kind: PaymentProviderKind): string {
  return `${orderNumber}-${kind === 'OPAY' ? 'OP' : 'MN'}-${randomCode(10)}`;
}

export type InitiateResult =
  | { outcome: 'redirect'; checkoutUrl: string; transactionId: string; reference: string }
  | { outcome: 'already_paid' };

/**
 * Start (or resume) a payment. Before charging again it asks the provider about
 * every earlier attempt, so someone who paid, closed the tab and came back is
 * not charged twice.
 */
export async function initiatePaymentForOrder(orderId: string, kind: PaymentProviderKind): Promise<InitiateResult> {
  const provider = getPaymentProvider(kind);
  if (!provider.isConfigured()) {
    throw new PaymentUserError('That payment method is not available right now. Please choose another.');
  }

  const earlier = await prisma.paymentTransaction.findMany({
    where: { orderId, environment: PAYMENT_ENV, provider: { not: 'MANUAL' }, status: { in: OPEN }, checkoutUrl: { not: null } },
    select: { provider: true, providerReference: true },
  });
  for (const attempt of earlier) {
    try {
      const { outcome, checkoutSpent } = await confirmPaymentByReference(
        attempt.provider as PaymentProviderKind,
        attempt.providerReference,
      );
      if (outcome === 'paid' || outcome === 'already_paid') return { outcome: 'already_paid' };
      if (outcome === 'pending' && checkoutSpent) {
        // Reconciliation still watches abandoned attempts for a day, in case that card was charged after all.
        await prisma.paymentTransaction.updateMany({
          where: { provider: attempt.provider, providerReference: attempt.providerReference, status: { in: OPEN } },
          data: { status: 'ABANDONED', note: 'A card was tried and not accepted' },
        });
      }
    } catch (err) {
      // Not knowing is not a reason to block the customer; reconciliation retries.
      console.error('[payments] could not check earlier attempt', attempt.providerReference, errorText(err));
    }
  }

  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.paidAt) return { outcome: 'already_paid' };
  if (order.status !== 'PENDING_PAYMENT' || (order.expiresAt && order.expiresAt <= new Date())) {
    throw new PaymentUserError(
      order.status === 'PENDING_CONFIRMATION'
        ? 'An attendant needs to confirm this order before it can be paid for.'
        : 'This order is no longer open for payment. Please place a new order.',
    );
  }

  const open = await prisma.paymentTransaction.findFirst({
    where: { orderId, provider: kind, status: { in: OPEN } },
    orderBy: { createdAt: 'desc' },
  });
  if (open) {
    const age = Date.now() - open.createdAt.getTime();
    if (
      open.checkoutUrl &&
      open.environment === PAYMENT_ENV &&
      open.amountKobo === order.totalKobo &&
      age < REUSE_CHECKOUT_MS
    ) {
      return {
        outcome: 'redirect',
        checkoutUrl: open.checkoutUrl,
        transactionId: open.id,
        reference: open.providerReference,
      };
    }
    if (!open.checkoutUrl && age < OPENING_GRACE_MS) throw alreadyOpening();
    await prisma.paymentTransaction.updateMany({
      where: { id: open.id, status: { in: OPEN } },
      data: { status: 'ABANDONED', note: 'Replaced by a newer attempt' },
    });
  }

  const reference = newPaymentReference(order.orderNumber, kind);
  let transactionId: string;
  try {
    const created = await prisma.paymentTransaction.create({
      data: {
        orderId: order.id,
        provider: kind,
        environment: PAYMENT_ENV,
        status: 'INITIATED',
        providerReference: reference,
        amountKobo: order.totalKobo,
        currency: 'NGN',
      },
      select: { id: true },
    });
    transactionId = created.id;
  } catch (err) {
    // One open attempt per order and provider is enforced by the database.
    if (isUniqueViolation(err)) throw alreadyOpening();
    throw err;
  }

  try {
    const result = await provider.initiate({
      reference,
      orderNumber: order.orderNumber,
      amountKobo: order.totalKobo,
      currency: 'NGN',
      customer: {
        name: order.customerName,
        email: order.guestEmail ?? '',
        phone: order.guestPhone ?? order.deliveryPhone ?? undefined,
      },
      callbackUrl: `${env.NEXT_PUBLIC_APP_URL}/checkout/return?ref=${encodeURIComponent(reference)}`,
    });

    await prisma.$transaction([
      prisma.paymentTransaction.update({
        where: { id: transactionId },
        data: {
          status: 'PENDING',
          providerTransactionId: result.providerTransactionId,
          checkoutUrl: result.checkoutUrl,
          rawInitiateResponse: result.raw as Prisma.InputJsonValue,
        },
      }),
      prisma.order.updateMany({
        where: { id: order.id, status: 'PENDING_PAYMENT' },
        data: { expiresAt: paymentWindowExpiry(order) },
      }),
    ]);
    return { outcome: 'redirect', checkoutUrl: result.checkoutUrl, transactionId, reference };
  } catch (err) {
    await prisma.paymentTransaction.updateMany({
      where: { id: transactionId, status: 'INITIATED' },
      data: { status: 'FAILED', note: errorText(err).slice(0, 500) },
    });
    throw err;
  }
}

/** Result of trying to confirm a payment. */
export interface ConfirmResult {
  outcome: 'paid' | 'already_paid' | 'pending' | 'failed' | 'amount_mismatch' | 'refund_due' | 'reversed' | 'not_found';
  orderNumber?: string;
  accessToken?: string;
  checkoutSpent?: boolean;
}

/**
 * Server-side confirmation used by the browser-return page, webhooks, the
 * reconciliation job and the admin "re-check" button. Calls the provider's
 * verify() (never trusts the caller), checks the result, applies it once.
 */
export async function confirmPaymentByReference(kind: PaymentProviderKind, reference: string): Promise<ConfirmResult> {
  const transaction = await prisma.paymentTransaction.findUnique({
    where: { provider_providerReference: { provider: kind, providerReference: reference } },
    include: { order: { select: { orderNumber: true, accessToken: true, paidAt: true, status: true } } },
  });
  // A sandbox payment must never count while live (or the other way round).
  if (!transaction || transaction.environment !== PAYMENT_ENV) return { outcome: 'not_found' };

  const ids = { orderNumber: transaction.order.orderNumber, accessToken: transaction.order.accessToken };
  if (transaction.status === 'AMOUNT_MISMATCH') return { outcome: 'amount_mismatch', ...ids };
  if (!UNSETTLED.includes(transaction.status)) {
    return { outcome: transaction.creditedAt ? 'already_paid' : 'refund_due', ...ids };
  }

  const verification = await getPaymentProvider(kind).verify({
    reference,
    providerTransactionId: transaction.providerTransactionId,
  });
  const outcome = await applyVerification(transaction, verification);

  if (outcome === 'paid') await notifyOrderPaid(transaction.orderId);
  return { outcome, checkoutSpent: verification.checkoutSpent, ...ids };
}

async function applyVerification(
  transaction: { id: string; orderId: string; provider: string; providerReference: string; providerTransactionId: string | null; amountKobo: number; currency: string },
  v: VerifyPaymentResult,
): Promise<ConfirmResult['outcome']> {
  const { id, orderId } = transaction;
  const kind = transaction.provider as PaymentProviderKind;

  await prisma.paymentTransaction.update({
    where: { id },
    data: {
      amountPaidKobo: v.amountPaidKobo ?? undefined,
      providerTransactionId: v.providerTransactionId ?? transaction.providerTransactionId,
      rawVerifyResponse: v.raw as Prisma.InputJsonValue,
      verifiedAt: new Date(),
    },
  });

  const settle = (status: PaymentStatus, note?: string) =>
    prisma.paymentTransaction.updateMany({ where: { id, status: { in: UNSETTLED } }, data: { status, note } });

  switch (v.status) {
    case 'PENDING':
      return 'pending';
    case 'FAILED':
      await settle('FAILED');
      return 'failed';
    case 'ABANDONED':
      await settle('ABANDONED');
      return 'failed';
    case 'REVERSED':
      await settle('REFUNDED', 'Reversed by the provider before the order was credited');
      return 'reversed';
  }

  // The provider says money arrived. Everything has to line up before we credit it.
  const problem =
    v.reference && v.reference !== transaction.providerReference
      ? `The provider answered for a different payment (${v.reference}).`
      : v.currency && v.currency.toUpperCase() !== transaction.currency
        ? `Paid in ${v.currency}, expected ${transaction.currency}.`
        : !amountMatches(transaction.amountKobo, v.amountPaidKobo)
          ? 'The amount paid does not match the order total.'
          : null;
  if (problem) {
    console.error(
      `[payments] MISMATCH ${transaction.providerReference}: ${problem} expected=${transaction.amountKobo} paid=${v.amountPaidKobo}`,
    );
    await prisma.$transaction(async (tx) => {
      await lockOrder(tx, orderId);
      const changed = await tx.paymentTransaction.updateMany({
        where: { id, status: { in: UNSETTLED } },
        data: { status: 'AMOUNT_MISMATCH', note: problem },
      });
      if (changed.count > 0) {
        await flagAttention(tx, orderId, `${problem} Check it in the provider dashboard, then refund or correct it.`);
      }
    });
    return 'amount_mismatch';
  }

  const applied = await prisma.$transaction((tx) =>
    applyVerifiedPayment(tx, { orderId, transactionId: id, provider: kind }),
  );
  if (applied === 'applied') return 'paid';
  return applied === 'already_applied' ? 'already_paid' : 'refund_due';
}

/** A payment we had credited has since been reversed or refunded at the provider. */
async function recordProviderReversal(kind: PaymentProviderKind, reference: string): Promise<ConfirmResult['outcome']> {
  const transaction = await prisma.paymentTransaction.findUnique({
    where: { provider_providerReference: { provider: kind, providerReference: reference } },
  });
  if (!transaction || transaction.environment !== PAYMENT_ENV) return 'not_found';
  if (transaction.status === 'REFUNDED') return 'reversed';

  // Same rule as for payments: the message is a hint, the API call is the answer.
  const v = await getPaymentProvider(kind).verify({
    reference,
    providerTransactionId: transaction.providerTransactionId,
  });
  await prisma.$transaction(async (tx) => {
    await lockOrder(tx, transaction.orderId);
    if (v.status === 'REVERSED') {
      await tx.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: 'REFUNDED',
          refundedAt: new Date(),
          refundedAmountKobo: transaction.amountPaidKobo ?? transaction.amountKobo,
          rawVerifyResponse: v.raw as Prisma.InputJsonValue,
        },
      });
      await flagAttention(tx, transaction.orderId, `${kind} reports this payment as refunded.`);
    } else {
      await flagAttention(
        tx,
        transaction.orderId,
        `${kind} sent a refund notice. Check it in their dashboard, then record the refund here.`,
      );
    }
  });
  return 'reversed';
}

/** The customer has not got their money back, whatever our records say. */
async function flagFailedRefund(kind: PaymentProviderKind, reference: string): Promise<ConfirmResult['outcome']> {
  const transaction = await prisma.paymentTransaction.findUnique({
    where: { provider_providerReference: { provider: kind, providerReference: reference } },
    select: { orderId: true, environment: true },
  });
  if (!transaction || transaction.environment !== PAYMENT_ENV) return 'not_found';
  await prisma.$transaction(async (tx) => {
    await lockOrder(tx, transaction.orderId);
    await flagAttention(tx, transaction.orderId, `${kind} could not complete a refund. Check it in their dashboard and send it again.`);
  });
  return 'refund_due';
}

/**
 * Ingest a raw webhook: check the signature, record the event, act on it.
 *
 * An event counts as a duplicate only once it has been fully processed. If
 * processing fails we answer 500, so the provider sends it again and the retry
 * is handled as if it were the first.
 */
export async function ingestWebhook(
  kind: PaymentProviderKind,
  input: WebhookInput,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const parsed = await getPaymentProvider(kind).handleWebhook(input);
  if (!parsed.signatureValid) {
    // Deliberately not stored. A forged event saved under a real transaction's
    // id would make the genuine one look like a duplicate.
    console.warn(`[webhook:${kind}] rejected: invalid signature`);
    return { status: 401, body: { ok: false, reason: 'invalid signature' } };
  }

  const key = { provider_eventId: { provider: kind, eventId: parsed.eventId } };
  await prisma.paymentWebhookEvent.createMany({
    data: {
      provider: kind,
      eventId: parsed.eventId,
      payloadHash: sha256Hex(input.rawBody),
      signatureValid: true,
      rawPayload: parsed.raw as Prisma.InputJsonValue,
    },
    skipDuplicates: true,
  });
  const event = await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: key });
  if (event.processedAt) return { status: 200, body: { ok: true, deduped: true } };

  const finish = (data: Prisma.PaymentWebhookEventUpdateInput) =>
    prisma.paymentWebhookEvent.update({ where: key, data: { ...data, attempts: { increment: 1 } } });

  // Refund notices carry only the provider's own reference.
  const reference =
    parsed.reference ??
    (parsed.providerTransactionId
      ? (
          await prisma.paymentTransaction.findFirst({
            where: { provider: kind, providerTransactionId: parsed.providerTransactionId },
            select: { providerReference: true },
          })
        )?.providerReference
      : undefined);
  if (!reference) {
    await finish({ processedAt: new Date(), lastError: 'No payment reference in the payload' });
    return { status: 200, body: { ok: true, ignored: 'no reference' } };
  }

  try {
    const outcome =
      parsed.status === 'REVERSED'
        ? await recordProviderReversal(kind, reference)
        : parsed.refundFailed
          ? await flagFailedRefund(kind, reference)
          : (await confirmPaymentByReference(kind, reference)).outcome;

    // "Paid", says the webhook; "still pending", says the API. Ask for a retry
    // instead of filing the event away as handled.
    if (parsed.status === 'PAID' && outcome === 'pending') {
      await finish({ lastError: 'Provider API still reports the payment as pending' });
      return { status: 503, body: { ok: false, outcome, retry: true } };
    }

    const transaction = await prisma.paymentTransaction.findUnique({
      where: { provider_providerReference: { provider: kind, providerReference: reference } },
      select: { id: true },
    });
    await finish({
      processedAt: new Date(),
      lastError: null,
      ...(transaction ? { transaction: { connect: { id: transaction.id } } } : {}),
    });
    return { status: 200, body: { ok: true, outcome } };
  } catch (err) {
    await finish({ lastError: errorText(err).slice(0, 500) }).catch(() => undefined);
    throw err;
  }
}

/**
 * Ask the provider about payments we never heard back on. Covers webhooks that
 * were lost and customers who closed the tab. Also re-checks recently abandoned
 * attempts, because a bank transfer can land after the checkout page expires.
 */
export async function reconcilePendingPayments(take = 25): Promise<{ checked: number; paid: number; errors: number }> {
  const now = Date.now();
  const stale = await prisma.paymentTransaction.findMany({
    where: {
      environment: PAYMENT_ENV,
      provider: { not: 'MANUAL' },
      checkoutUrl: { not: null },
      updatedAt: { lt: new Date(now - 3 * 60_000) },
      OR: [
        { status: { in: OPEN }, createdAt: { gt: new Date(now - 7 * 86_400_000) } },
        { status: 'ABANDONED', createdAt: { gt: new Date(now - 86_400_000) } },
      ],
    },
    orderBy: { updatedAt: 'asc' }, // verify() touches the row, so this rotates
    take,
    select: { provider: true, providerReference: true },
  });

  const summary = { checked: 0, paid: 0, errors: 0 };
  for (const t of stale) {
    summary.checked++;
    try {
      const { outcome } = await confirmPaymentByReference(t.provider as PaymentProviderKind, t.providerReference);
      if (outcome === 'paid') summary.paid++;
    } catch (err) {
      summary.errors++;
      console.error('[payments] reconcile failed for', t.providerReference, errorText(err));
    }
  }
  return summary;
}

/**
 * An administrator has seen a bank transfer land in the business account.
 * Only for WhatsApp orders an attendant already confirmed (including ones that
 * expired overnight before anyone could check the bank), only when the owner
 * has switched it on, and only for the exact amount. The bank reference is
 * unique, so one transfer cannot be used for two orders.
 */
export async function recordManualPayment(
  input: { orderId: string; amountKobo: number; bankReference: string; note?: string | null },
  adminId: string,
): Promise<{ orderNumber: string }> {
  const bankReference = input.bankReference.trim().toUpperCase().replace(/\s+/g, ' ');
  try {
    const orderNumber = await prisma.$transaction(async (tx) => {
      const settings = await tx.settings.findUnique({
        where: { id: 'singleton' },
        select: { manualPaymentsEnabled: true },
      });
      if (!settings?.manualPaymentsEnabled) throw new TransitionError('Recording bank transfers is switched off in Settings.');

      const order = await lockOrder(tx, input.orderId);
      if (order.channel !== 'WHATSAPP' || !['PENDING_PAYMENT', 'EXPIRED'].includes(order.status) || !order.confirmedAt) {
        throw new TransitionError('Only a confirmed WhatsApp order that is awaiting payment can be marked paid this way.');
      }
      if (!amountMatches(order.totalKobo, input.amountKobo)) {
        throw new TransitionError('The amount received must match the order total exactly.');
      }
      const now = new Date();
      const transaction = await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          provider: 'MANUAL',
          environment: PAYMENT_ENV,
          status: 'PENDING',
          providerReference: bankReference,
          amountKobo: order.totalKobo,
          amountPaidKobo: input.amountKobo,
          verifiedAt: now,
          recordedById: adminId,
          note: input.note?.trim() || null,
        },
      });
      await applyVerifiedPayment(tx, {
        orderId: order.id,
        transactionId: transaction.id,
        provider: 'MANUAL',
        actorId: adminId,
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'payment.manual_recorded',
          entity: 'PaymentTransaction',
          entityId: transaction.id,
          meta: { bankReference, amountKobo: input.amountKobo },
        },
      });
      return order.orderNumber;
    });
    await notifyOrderPaid(input.orderId);
    return { orderNumber };
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new TransitionError('That bank reference has already been used for another payment.');
    }
    throw err;
  }
}

function alreadyOpening(): PaymentUserError {
  return new PaymentUserError('Your payment page is already being opened. Please wait a few seconds and try again.');
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
