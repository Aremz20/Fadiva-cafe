import 'server-only';
import { createHmac } from 'node:crypto';
import { env, opayBaseUrl } from '@/env';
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
import { fetchWithTimeout, parseKobo, safeEqualHex, sha256Hex } from './util';

/**
 * OPay Cashier (hosted checkout), Nigeria.
 *
 * Flow: initiate() -> OPay returns a hosted `cashierUrl` -> customer pays there
 * -> OPay POSTs our webhook -> we check its signature -> we ALSO call verify()
 * (status query) before marking the order paid.
 *
 * Checked against OPay's Nigerian docs on 2026-12-22 (documentation.opaycheckout.com:
 * cashier-create, query-payment-status, callback-signature). Two different
 * signatures are in play:
 *   - requests we send:   HMAC-SHA512   over the JSON body
 *   - callbacks we get:   HMAC-SHA3-512 over a fixed text template
 */
const CREATE_PATH = '/api/v1/international/cashier/create';
const STATUS_PATH = '/api/v1/international/cashier/status';

function requestSignature(bodyJson: string): string {
  return createHmac('sha512', env.OPAY_PRIVATE_KEY).update(bodyJson).digest('hex');
}

/**
 * The exact text OPay signs for a callback. Key names, order and the t/f for
 * `refunded` are OPay's; changing a character breaks every webhook.
 */
export function callbackSignatureText(p: Record<string, unknown>): string {
  const s = (v: unknown) => (v == null ? '' : String(v));
  const refunded = p.refunded === true || p.refunded === 'true' ? 't' : 'f';
  return (
    `{Amount:"${s(p.amount)}",Currency:"${s(p.currency)}",Reference:"${s(p.reference)}",Refunded:${refunded},` +
    `Status:"${s(p.status)}",Timestamp:"${s(p.timestamp)}",Token:"${s(p.token)}",TransactionID:"${s(p.transactionId)}"}`
  );
}
export function callbackSignature(p: Record<string, unknown>, privateKey: string): string {
  return createHmac('sha3-512', privateKey).update(callbackSignatureText(p)).digest('hex');
}

function mapStatus(raw: unknown): NormalizedPaymentStatus {
  switch (String(raw ?? '').toUpperCase()) {
    case 'SUCCESS':
    case 'SUCCESSFUL':
      return 'PAID';
    case 'INITIAL':
    case 'PENDING':
    case 'PROCESSING':
      return 'PENDING';
    case 'CLOSE':
    case 'CLOSED':
    case 'EXPIRED':
    case 'CANCELLED':
      return 'ABANDONED';
    default:
      return 'FAILED';
  }
}

interface OpayEnvelope<T> {
  code: string;
  message: string;
  data?: T;
}

export class OpayProvider implements PaymentProvider {
  readonly kind = 'OPAY' as const;

  isConfigured(): boolean {
    return Boolean(env.OPAY_MERCHANT_ID && env.OPAY_PUBLIC_KEY && env.OPAY_PRIVATE_KEY);
  }

  private async post<T>(path: string, bodyJson: string, bearer: string): Promise<OpayEnvelope<T>> {
    let res: Response;
    try {
      res = await fetchWithTimeout(`${opayBaseUrl()}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
          MerchantId: env.OPAY_MERCHANT_ID,
        },
        body: bodyJson,
      });
    } catch (err) {
      throw new PaymentProviderError('OPAY', `network error calling ${path}`, err);
    }
    const text = await res.text();
    let json: OpayEnvelope<T>;
    try {
      json = JSON.parse(text) as OpayEnvelope<T>;
    } catch {
      throw new PaymentProviderError('OPAY', `non-JSON response (${res.status}) from ${path}`);
    }
    if (!res.ok || json.code !== '00000') {
      throw new PaymentProviderError('OPAY', `${path}: ${json.code ?? res.status} ${json.message ?? ''}`.trim());
    }
    return json;
  }

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const body = JSON.stringify({
      amount: { currency: input.currency, total: input.amountKobo }, // "cent unit" = kobo
      callbackUrl: `${env.NEXT_PUBLIC_APP_URL}/api/payments/opay/webhook`,
      cancelUrl: input.callbackUrl,
      country: 'NG',
      customerVisitSource: 'BROWSER',
      displayName: 'Fadiva',
      expireAt: 30, // minutes
      product: {
        description: `Fadiva order ${input.orderNumber}`,
        name: `Fadiva order ${input.orderNumber}`,
      },
      reference: input.reference,
      returnUrl: input.callbackUrl,
      userInfo: {
        userEmail: input.customer.email,
        userMobile: input.customer.phone ?? '',
        userName: input.customer.name,
      },
    });
    const json = await this.post<{ reference: string; orderNo: string; cashierUrl: string }>(
      CREATE_PATH,
      body,
      env.OPAY_PUBLIC_KEY, // cashier/create is authorised with the public key
    );
    if (!json.data?.cashierUrl) {
      throw new PaymentProviderError('OPAY', 'initiate: missing cashierUrl in response');
    }
    return {
      providerReference: json.data.reference ?? input.reference,
      providerTransactionId: json.data.orderNo ?? null,
      checkoutUrl: json.data.cashierUrl,
      raw: json,
    };
  }

  async verify({ reference }: VerifyPaymentInput): Promise<VerifyPaymentResult> {
    // `reference` is OUR order number at OPay. (OPay's own id goes in a separate
    // `orderNo` field; sending it as `reference` finds nothing.)
    const body = JSON.stringify({ country: 'NG', reference });
    const json = await this.post<{
      reference?: string;
      status?: string;
      amount?: { total?: unknown; currency?: string };
      orderNo?: string;
    }>(STATUS_PATH, body, requestSignature(body));

    const status = mapStatus(json.data?.status);
    return {
      status,
      reference: json.data?.reference ?? null,
      // OPay echoes the order amount in every state; it is only "paid" on success.
      amountPaidKobo: status === 'PAID' ? parseKobo(json.data?.amount?.total) : null,
      currency: json.data?.amount?.currency ?? null,
      providerTransactionId: json.data?.orderNo ?? null,
      raw: json,
    };
  }

  async handleWebhook(input: WebhookInput): Promise<WebhookParseResult> {
    let parsed: { payload?: Record<string, unknown>; sha512?: string; type?: string };
    try {
      parsed = JSON.parse(input.rawBody) ?? {};
    } catch {
      return rejected(input.rawBody);
    }
    const payload = parsed.payload;
    if (!payload || typeof payload !== 'object' || !env.OPAY_PRIVATE_KEY) return rejected(input.rawBody);

    const signatureValid = safeEqualHex(callbackSignature(payload, env.OPAY_PRIVATE_KEY), String(parsed.sha512 ?? ''));
    const refunded = payload.refunded === true || payload.refunded === 'true';
    const status = refunded ? 'REVERSED' : mapStatus(payload.status);
    const transactionId = payload.transactionId == null ? null : String(payload.transactionId);
    const reference = payload.reference == null ? null : String(payload.reference);

    return {
      signatureValid,
      // One payment can produce several events (pending, success, refund), so the
      // status belongs in the key. On its own the id would hide later events.
      eventId: transactionId
        ? `opay:${transactionId}:${String(payload.status ?? '')}:${refunded ? 'refund' : 'payment'}`
        : `opay:${reference ?? 'unknown'}:${sha256Hex(input.rawBody)}`,
      reference,
      status,
      amountPaidKobo: parseKobo(payload.amount),
      providerTransactionId: transactionId,
      raw: parsed,
    };
  }
}

function rejected(rawBody: string): WebhookParseResult {
  return {
    signatureValid: false,
    eventId: `opay:invalid:${sha256Hex(rawBody)}`,
    reference: null,
    status: 'FAILED',
    amountPaidKobo: null,
    providerTransactionId: null,
    raw: null,
  };
}
