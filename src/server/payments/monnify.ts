import 'server-only';
import { createHmac } from 'node:crypto';
import { env, isLivePayments, monnifyBaseUrl } from '@/env';
import {
  type InitiatePaymentInput,
  type InitiatePaymentResult,
  type NormalizedPaymentStatus,
  type PaymentProvider,
  PaymentProviderError,
  type VerifyPaymentInput,
  type VerifyPaymentResult,
  type WebhookInput,
  type WebhookParseResult,
} from './types';
import { fetchWithTimeout, koboToNairaNumber, parseNairaToKobo, safeEqualHex, sha256Hex } from './util';

/**
 * Moniepoint / Monnify Checkout API integration (server-side).
 *
 * Monnify transacts in NAIRA (major units) — every amount crossing this
 * boundary is converted to/from kobo here so the rest of the app stays in kobo.
 *
 * Flow: auth (Basic) -> init-transaction -> redirect to `checkoutUrl` ->
 * Monnify POSTs our webhook with a `monnify-signature` header (HMAC-SHA512 of
 * the raw body, keyed with the secret) -> we check the signature AND re-query
 * the transaction AND check the amount before marking paid.
 *
 * Checked against developers.monnify.com on 2026-12-22.
 */
const AUTH_PATH = '/api/v1/auth/login';
const INIT_PATH = '/api/v1/merchant/transactions/init-transaction';
const STATUS_PATH = (transactionReference: string) =>
  `/api/v2/transactions/${encodeURIComponent(transactionReference)}`;
const QUERY_PATH = (paymentReference: string) =>
  `/api/v2/merchant/transactions/query?paymentReference=${encodeURIComponent(paymentReference)}`;

interface MonnifyEnvelope<T> {
  requestSuccessful: boolean;
  responseMessage: string;
  responseCode: string;
  responseBody: T;
}

function mapStatus(raw: unknown): NormalizedPaymentStatus {
  switch (String(raw ?? '').toUpperCase()) {
    case 'PAID':
    // Money did arrive in these three, just not the right amount. They map to
    // PAID so the amount check can catch and flag them instead of calling a
    // real payment "failed".
    case 'OVERPAID':
    case 'PARTIALLY_PAID':
    case 'UNDERPAID':
      return 'PAID';
    case 'PENDING':
    case 'AWAITING_PAYMENT':
      return 'PENDING';
    case 'EXPIRED':
    case 'CANCELLED':
    case 'ABANDONED':
      return 'ABANDONED';
    case 'REVERSED':
    case 'REFUNDED':
      return 'REVERSED';
    default:
      return 'FAILED';
  }
}

/** Token shared by calls on the same instance until shortly before it expires. */
let cachedToken: { value: string; expiresAt: number } | null = null;
export function clearMonnifyTokenCache(): void {
  cachedToken = null;
}

export class MonnifyProvider implements PaymentProvider {
  readonly kind = 'MONNIFY' as const;

  isConfigured(): boolean {
    return Boolean(env.MONNIFY_API_KEY && env.MONNIFY_SECRET_KEY && env.MONNIFY_CONTRACT_CODE);
  }

  private async request<T>(path: string, init: RequestInit): Promise<{ res: Response; json: MonnifyEnvelope<T> }> {
    let res: Response;
    try {
      res = await fetchWithTimeout(`${monnifyBaseUrl()}${path}`, init);
    } catch (err) {
      throw new PaymentProviderError('MONNIFY', `network error calling ${path.split('?')[0]}`, err);
    }
    try {
      return { res, json: (await res.json()) as MonnifyEnvelope<T> };
    } catch (err) {
      throw new PaymentProviderError('MONNIFY', `non-JSON response (${res.status}) from ${path.split('?')[0]}`, err);
    }
  }

  private async accessToken(): Promise<string> {
    if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;
    const basic = Buffer.from(`${env.MONNIFY_API_KEY}:${env.MONNIFY_SECRET_KEY}`).toString('base64');
    const { res, json } = await this.request<{ accessToken: string; expiresIn?: number }>(AUTH_PATH, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok || !json.requestSuccessful || !json.responseBody?.accessToken) {
      throw new PaymentProviderError('MONNIFY', `auth failed: ${json.responseMessage ?? res.status}`);
    }
    const lifetime = Number(json.responseBody.expiresIn ?? 0);
    cachedToken = {
      value: json.responseBody.accessToken,
      expiresAt: Date.now() + Math.max(0, lifetime - 120) * 1000,
    };
    return cachedToken.value;
  }

  private async authed<T>(path: string, init: RequestInit): Promise<MonnifyEnvelope<T>> {
    const call = async () =>
      this.request<T>(path, {
        ...init,
        headers: { Authorization: `Bearer ${await this.accessToken()}`, 'Content-Type': 'application/json' },
      });

    let { res, json } = await call();
    if (res.status === 401) {
      clearMonnifyTokenCache(); // revoked or expired early: sign in once more
      ({ res, json } = await call());
    }
    if (!res.ok || !json.requestSuccessful) {
      throw new PaymentProviderError('MONNIFY', `${path.split('?')[0]}: ${json.responseMessage ?? res.status}`);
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

  async verify({ reference, providerTransactionId }: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    // The status endpoint is keyed by Monnify's own reference. If we never
    // learned it (init timed out after reaching Monnify), look up by ours.
    const path = providerTransactionId ? STATUS_PATH(providerTransactionId) : QUERY_PATH(reference);
    const { responseBody: body, ...envelope } = await this.authed<{
      paymentStatus?: string;
      amountPaid?: unknown; // a string ("100.00") here, a number in webhooks
      currency?: string;
      currencyCode?: string;
      transactionReference?: string;
      paymentReference?: string;
      cardDetails?: unknown;
    }>(path, { method: 'GET' });

    return {
      status: mapStatus(body?.paymentStatus),
      reference: body?.paymentReference ?? null,
      amountPaidKobo: parseNairaToKobo(body?.amountPaid),
      currency: body?.currency ?? body?.currencyCode ?? null,
      providerTransactionId: body?.transactionReference ?? null,
      // After a declined card Monnify still says PENDING, but answers every other
      // card on that page with "Duplicate transaction" (sandbox, 23 Dec 2026).
      checkoutSpent: mapStatus(body?.paymentStatus) === 'PENDING' && body?.cardDetails != null,
      raw: { ...envelope, responseBody: body },
    };
  }

  async handleWebhook(input: WebhookInput): Promise<WebhookParseResult> {
    const provided = input.headers.get('monnify-signature') ?? '';
    const signed =
      Boolean(env.MONNIFY_SECRET_KEY) &&
      safeEqualHex(createHmac('sha512', env.MONNIFY_SECRET_KEY).update(input.rawBody).digest('hex'), provided);
    // Monnify does not sign SANDBOX notifications. There an unsigned call is
    // accepted purely as a nudge to call verify(); a wrong signature is still
    // refused, and live mode always requires a valid one.
    const signatureValid = signed || (!isLivePayments && provided === '');

    let body: { eventType?: string; eventData?: Record<string, unknown> };
    try {
      body = JSON.parse(input.rawBody) ?? {};
    } catch {
      return {
        signatureValid: false,
        eventId: `monnify:invalid:${sha256Hex(input.rawBody)}`,
        reference: null,
        status: 'FAILED',
        amountPaidKobo: null,
        providerTransactionId: null,
        raw: null,
      };
    }

    const data = body.eventData ?? {};
    const eventType = String(body.eventType ?? 'event');
    const text = (v: unknown) => (v == null ? null : String(v));
    const reference = text(data.paymentReference);
    const txRef = text(data.transactionReference);

    let status = mapStatus(data.paymentStatus ?? (eventType === 'SUCCESSFUL_TRANSACTION' ? 'PAID' : undefined));
    if (eventType === 'SUCCESSFUL_REFUND') status = 'REVERSED';

    return {
      signatureValid,
      eventId: txRef
        ? `monnify:${eventType}:${txRef}:${text(data.refundReference) ?? String(data.paymentStatus ?? '')}`
        : `monnify:${eventType}:${reference ?? 'unknown'}:${sha256Hex(input.rawBody)}`,
      reference,
      status,
      amountPaidKobo: parseNairaToKobo(data.amountPaid),
      providerTransactionId: txRef,
      refundFailed: eventType === 'FAILED_REFUND',
      raw: body,
    };
  }
}
