import 'server-only';
import { createHmac } from 'node:crypto';
import { env, paymentsMockEnabled } from '@/env';
import { prisma } from '@/lib/prisma';
import {
  type InitiatePaymentInput,
  type InitiatePaymentResult,
  type NormalizedPaymentStatus,
  type PaymentProvider,
  type PaymentProviderKind,
  type VerifyPaymentInput,
  type VerifyPaymentResult,
  type WebhookInput,
  type WebhookParseResult,
} from './types';
import { safeEqualHex, sha256Hex } from './util';

/**
 * Simulated payment provider for local development (PAYMENTS_MOCK=1).
 *
 * The REAL pipeline stays intact — initiate() creates a PaymentTransaction, the
 * customer is redirected to a simulated hosted checkout, that page feeds a
 * synthetic webhook through ingestWebhook(), and confirmPaymentByReference()
 * still calls verify() and checks the amount before the order is marked paid.
 * Only the outbound HTTP to OPay / Monnify is replaced.
 *
 * Production cannot reach this class: env.ts refuses to boot with the flag on,
 * `paymentsMockEnabled` is false in any production build, and the constructor
 * below throws if something still tries.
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
const SIGNATURE_HEADER = 'x-fadiva-mock-signature';

/** Build a signed synthetic webhook, so the public endpoint is not wide open even in dev. */
export function mockWebhook(body: { reference: string; decision: string; nonce?: string }): WebhookInput {
  const rawBody = JSON.stringify(body);
  return {
    rawBody,
    headers: new Headers({
      'content-type': 'application/json',
      [SIGNATURE_HEADER]: createHmac('sha256', env.AUTH_SECRET).update(rawBody).digest('hex'),
    }),
  };
}

export class MockPaymentProvider implements PaymentProvider {
  constructor(readonly kind: PaymentProviderKind) {
    if (!paymentsMockEnabled || env.NODE_ENV === 'production') {
      throw new Error('Mock payments are not available in this environment.');
    }
  }

  isConfigured(): boolean {
    return true;
  }

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    return {
      providerReference: input.reference,
      providerTransactionId: `MOCK-${this.kind}-${sha256Hex(input.reference).slice(0, 12)}`,
      checkoutUrl: `${env.NEXT_PUBLIC_APP_URL}/checkout/mock/${this.kind.toLowerCase()}/${encodeURIComponent(input.reference)}`,
      raw: { mock: true, reference: input.reference, amountKobo: input.amountKobo },
    };
  }

  async verify({ reference }: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    const tx = await prisma.paymentTransaction.findUnique({
      where: { provider_providerReference: { provider: this.kind, providerReference: reference } },
    });
    const lastEvent = tx
      ? await prisma.paymentWebhookEvent.findFirst({
          where: { provider: this.kind, rawPayload: { path: ['reference'], equals: reference } },
          orderBy: { receivedAt: 'desc' },
        })
      : null;
    const decision = (lastEvent?.rawPayload as { decision?: string } | null)?.decision ?? 'pending';
    const status = DECISION_STATUS[decision] ?? 'PENDING';

    return {
      status,
      reference,
      amountPaidKobo:
        !tx || status !== 'PAID' ? null : decision === 'underpay' ? Math.max(0, tx.amountKobo - 5000) : tx.amountKobo,
      currency: 'NGN',
      providerTransactionId: tx?.providerTransactionId ?? null,
      raw: { mock: true, decision },
    };
  }

  async handleWebhook(input: WebhookInput): Promise<WebhookParseResult> {
    let body: { reference?: string; decision?: string } = {};
    try {
      body = JSON.parse(input.rawBody) ?? {};
    } catch {
      // falls through as an unsigned event
    }
    const expected = createHmac('sha256', env.AUTH_SECRET).update(input.rawBody).digest('hex');
    return {
      signatureValid: safeEqualHex(expected, input.headers.get(SIGNATURE_HEADER) ?? ''),
      eventId: `mock:${this.kind}:${sha256Hex(input.rawBody)}`,
      reference: body.reference ?? null,
      status: DECISION_STATUS[body.decision ?? 'pending'] ?? 'PENDING',
      amountPaidKobo: null, // verify() supplies the authoritative amount
      providerTransactionId: null,
      raw: body,
    };
  }
}
