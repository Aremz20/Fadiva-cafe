import 'server-only';
import { env } from '@/env';
import { prisma } from '@/lib/prisma';
import {
  type InitiatePaymentInput,
  type InitiatePaymentResult,
  type NormalizedPaymentStatus,
  type PaymentProvider,
  type PaymentProviderKind,
  type VerifyPaymentResult,
  type WebhookInput,
  type WebhookParseResult,
} from './types';
import { sha256Hex } from './util';

/**
 * Simulated payment provider for local development (PAYMENTS_MOCK=1).
 *
 * The REAL pipeline stays intact — initiate() creates a PaymentTransaction, the
 * customer is redirected to a simulated hosted checkout, that page feeds a
 * synthetic webhook through ingestWebhook(), and confirmPaymentByReference()
 * still calls verify() and checks the amount before the order is marked paid.
 * Only the outbound HTTP to OPay / Monnify is replaced.
 *
 * The customer's choice is carried in the synthetic webhook payload and
 * persisted as a PaymentWebhookEvent; verify() reads it back from there (a
 * store neither the orchestrator nor anything else overwrites).
 */
const DECISION_STATUS: Record<string, NormalizedPaymentStatus> = {
  success: 'PAID',
  // "underpay" simulates a tampered/short payment: provider reports PAID but
  // for less than we asked — the orchestrator must reject it.
  underpay: 'PAID',
  fail: 'FAILED',
  abandon: 'ABANDONED',
  pending: 'PENDING',
};

export class MockPaymentProvider implements PaymentProvider {
  constructor(readonly kind: PaymentProviderKind) {}

  isConfigured(): boolean {
    return true;
  }

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const checkoutUrl = `${env.NEXT_PUBLIC_APP_URL}/checkout/mock/${this.kind.toLowerCase()}/${encodeURIComponent(
      input.reference,
    )}`;
    return {
      providerReference: input.reference,
      providerTransactionId: `MOCK-${this.kind}-${Date.now()}`,
      checkoutUrl,
      raw: { mock: true, ...input },
    };
  }

  async verify(reference: string): Promise<VerifyPaymentResult> {
    const tx = await prisma.paymentTransaction.findFirst({
      where: {
        provider: this.kind,
        OR: [{ providerReference: reference }, { providerTransactionId: reference }],
      },
    });
    if (!tx) {
      return { status: 'PENDING', amountPaidKobo: null, currency: 'NGN', providerTransactionId: null, raw: { mock: true } };
    }

    const lastEvent = await prisma.paymentWebhookEvent.findFirst({
      where: { provider: this.kind, rawPayload: { path: ['reference'], equals: tx.providerReference } },
      orderBy: { receivedAt: 'desc' },
    });
    const decision =
      (lastEvent?.rawPayload as { decision?: string } | null)?.decision ?? 'pending';
    const status = DECISION_STATUS[decision] ?? 'PENDING';

    const amountPaidKobo =
      status !== 'PAID'
        ? null
        : decision === 'underpay'
          ? Math.max(0, tx.amountKobo - 5000)
          : tx.amountKobo;

    return {
      status,
      amountPaidKobo,
      currency: 'NGN',
      providerTransactionId: tx.providerTransactionId,
      raw: { mock: true, decision },
    };
  }

  async handleWebhook(input: WebhookInput): Promise<WebhookParseResult> {
    const body = JSON.parse(input.rawBody) as { reference?: string; decision?: string };
    const decision = body.decision ?? 'pending';

    return {
      // Mock webhooks are trusted by construction (same-origin server action).
      signatureValid: true,
      eventId: `mock:${this.kind}:${body.reference}:${decision}:${sha256Hex(input.rawBody)}`,
      reference: body.reference ?? null,
      status: DECISION_STATUS[decision] ?? 'PENDING',
      amountPaidKobo: null, // verify() supplies the authoritative amount
      providerTransactionId: null,
      raw: body,
    };
  }
}
