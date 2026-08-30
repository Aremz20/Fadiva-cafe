import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env, isLivePayments, monnifyBaseUrl } from '@/env';
import {
  type InitiatePaymentInput,
  type InitiatePaymentResult,
  type NormalizedPaymentStatus,
  type PaymentProvider,
  PaymentProviderError,
  type VerifyPaymentResult,
  type WebhookInput,
  type WebhookParseResult,
} from './types';
import { koboToNairaNumber, nairaNumberToKobo, sha256Hex } from './util';

/**
 * Moniepoint / Monnify Checkout API integration (server-side).
 *
 * Monnify transacts in NAIRA (major units) — every amount crossing this
 * boundary is converted to/from kobo here so the rest of the app stays in kobo.
 *
 * Flow: auth (Basic) -> init-transaction -> redirect to `checkoutUrl` ->
 * Monnify POSTs our webhook with a `monnify-signature` header (HMAC-SHA512 of
 * the raw body, keyed with the secret) -> we verify signature AND re-query the
 * transaction AND check the amount before marking paid.
 */

const AUTH_PATH = '/api/v1/auth/login';
const INIT_PATH = '/api/v1/merchant/transactions/init-transaction';
const VERIFY_PATH = (ref: string) => `/api/v2/transactions/${encodeURIComponent(ref)}`;

interface MonnifyEnvelope<T> {
  requestSuccessful: boolean;
  responseMessage: string;
  responseCode: string;
  responseBody: T;
}

function mapStatus(raw: string | undefined): NormalizedPaymentStatus {
  switch ((raw ?? '').toUpperCase()) {
    case 'PAID':
      return 'PAID';
    case 'PENDING':
    case 'AWAITING_PAYMENT':
      return 'PENDING';
    case 'EXPIRED':
    case 'CANCELLED':
    case 'ABANDONED':
      return 'ABANDONED';
    default:
      return 'FAILED';
  }
}

export class MonnifyProvider implements PaymentProvider {
  readonly kind = 'MONNIFY' as const;

  isConfigured(): boolean {
    return Boolean(env.MONNIFY_API_KEY && env.MONNIFY_SECRET_KEY && env.MONNIFY_CONTRACT_CODE);
  }

  private async accessToken(): Promise<string> {
    const basic = Buffer.from(`${env.MONNIFY_API_KEY}:${env.MONNIFY_SECRET_KEY}`).toString('base64');
    const res = await fetch(`${monnifyBaseUrl()}${AUTH_PATH}`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
    }).catch((err) => {
      throw new PaymentProviderError('MONNIFY', 'network error during auth', err);
    });
    const json = (await res.json()) as MonnifyEnvelope<{ accessToken: string }>;
    if (!res.ok || !json.requestSuccessful || !json.responseBody?.accessToken) {
      throw new PaymentProviderError('MONNIFY', `auth failed: ${json.responseMessage ?? res.status}`);
    }
    return json.responseBody.accessToken;
  }

  private async authed<T>(path: string, init: RequestInit): Promise<MonnifyEnvelope<T>> {
    const token = await this.accessToken();
    const res = await fetch(`${monnifyBaseUrl()}${path}`, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    }).catch((err) => {
      throw new PaymentProviderError('MONNIFY', `network error calling ${path}`, err);
    });
    const json = (await res.json()) as MonnifyEnvelope<T>;
    if (!res.ok || !json.requestSuccessful) {
      throw new PaymentProviderError('MONNIFY', `${path}: ${json.responseMessage ?? res.status}`);
    }
    return json;
  }

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const json = await this.authed<{
      transactionReference: string;
      paymentReference: string;
      checkoutUrl: string;
    }>(INIT_PATH, {
      method: 'POST',
      body: JSON.stringify({
        amount: koboToNairaNumber(input.amountKobo),
        customerName: input.customer.name,
        customerEmail: input.customer.email,
        paymentReference: input.reference,
        paymentDescription: `Fadiva order ${input.orderNumber}`,
        currencyCode: input.currency,
        contractCode: env.MONNIFY_CONTRACT_CODE,
        redirectUrl: input.callbackUrl,
        paymentMethods: ['CARD', 'ACCOUNT_TRANSFER', 'USSD'],
      }),
    });

    if (!json.responseBody?.checkoutUrl) {
      throw new PaymentProviderError('MONNIFY', 'initiate: missing checkoutUrl');
    }
    return {
      providerReference: input.reference,
      providerTransactionId: json.responseBody.transactionReference ?? null,
      checkoutUrl: json.responseBody.checkoutUrl,
      raw: json,
    };
  }

  async verify(reference: string): Promise<VerifyPaymentResult> {
    // v2 verify is keyed by Monnify's transactionReference. We stored our
    // paymentReference; Monnify also accepts `paymentReference` as a query on
    // the list endpoint, but the simplest reliable path is to pass the
    // transactionReference we saved at initiate time. Callers pass whichever id
    // is on the PaymentTransaction row.
    const json = await this.authed<{
      paymentStatus: string;
      amountPaid: number;
      totalPayable: number;
      currencyCode: string;
      transactionReference: string;
      paymentReference: string;
    }>(VERIFY_PATH(reference), { method: 'GET' });

    return {
      status: mapStatus(json.responseBody?.paymentStatus),
      amountPaidKobo:
        typeof json.responseBody?.amountPaid === 'number'
          ? nairaNumberToKobo(json.responseBody.amountPaid)
          : null,
      currency: json.responseBody?.currencyCode ?? null,
      providerTransactionId: json.responseBody?.transactionReference ?? null,
      raw: json,
    };
  }

  async handleWebhook(input: WebhookInput): Promise<WebhookParseResult> {
    const provided = input.headers.get('monnify-signature') ?? '';
    const expected = createHmac('sha512', env.MONNIFY_SECRET_KEY)
      .update(input.rawBody)
      .digest('hex');
    const signatureValid = safeEqualHex(expected, provided);

    let body: {
      eventType?: string;
      eventData?: Record<string, unknown>;
    };
    try {
      body = JSON.parse(input.rawBody);
    } catch {
      return {
        signatureValid,
        eventId: `monnify:invalid:${sha256Hex(input.rawBody)}`,
        reference: null,
        status: 'FAILED',
        amountPaidKobo: null,
        providerTransactionId: null,
        raw: input.rawBody,
      };
    }

    const data = body.eventData ?? {};
    const reference = (data.paymentReference as string | undefined) ?? null;
    const txRef = (data.transactionReference as string | undefined) ?? null;
    const amountPaid = data.amountPaid;

    return {
      signatureValid,
      eventId:
        txRef ??
        `monnify:${reference ?? 'unknown'}:${body.eventType ?? 'event'}:${sha256Hex(input.rawBody)}`,
      reference,
      status: mapStatus(
        (data.paymentStatus as string | undefined) ??
          (body.eventType === 'SUCCESSFUL_TRANSACTION' ? 'PAID' : undefined),
      ),
      amountPaidKobo: typeof amountPaid === 'number' ? nairaNumberToKobo(amountPaid) : null,
      providerTransactionId: txRef,
      raw: body,
    };
  }
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

export const MONNIFY_ACTIVE_ENV = isLivePayments ? 'LIVE' : 'SANDBOX';
