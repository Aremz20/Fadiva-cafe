import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env, isLivePayments, opayBaseUrl } from '@/env';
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
import { sha256Hex } from './util';

/**
 * OPay Checkout / Cashier integration (server-side).
 *
 * Flow: initiate() -> OPay returns a hosted `cashierUrl` -> customer pays there
 * -> OPay POSTs our webhook -> we verify the HMAC-SHA512 signature -> we ALSO
 * call verify() (status query) before marking the order paid.
 *
 * NOTE: OPay periodically revises endpoint paths and signing. The request
 * shapes below follow OPay's International Cashier docs; re-check them against
 * the live dashboard during sandbox sign-off. All of it is contained here.
 */

const CREATE_PATH = '/api/v1/international/cashier/create';
const STATUS_PATH = '/api/v1/international/cashier/status';

function signature(bodyJson: string): string {
  return createHmac('sha512', env.OPAY_PRIVATE_KEY).update(bodyJson).digest('hex');
}

function mapStatus(raw: string | undefined): NormalizedPaymentStatus {
  switch ((raw ?? '').toUpperCase()) {
    case 'SUCCESS':
    case 'SUCCESSFUL':
      return 'PAID';
    case 'PENDING':
    case 'INITIAL':
    case 'PROCESSING':
      return 'PENDING';
    case 'CLOSE':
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

  private async post<T>(path: string, body: unknown, auth: string): Promise<OpayEnvelope<T>> {
    const url = `${opayBaseUrl()}${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth}`,
          MerchantId: env.OPAY_MERCHANT_ID,
        },
        body: JSON.stringify(body),
        cache: 'no-store',
      });
    } catch (err) {
      throw new PaymentProviderError('OPAY', `network error calling ${path}`, err);
    }
    const text = await res.text();
    let json: OpayEnvelope<T>;
    try {
      json = JSON.parse(text) as OpayEnvelope<T>;
    } catch {
      throw new PaymentProviderError('OPAY', `non-JSON response (${res.status}): ${text.slice(0, 300)}`);
    }
    if (!res.ok || (json.code && json.code !== '00000')) {
      throw new PaymentProviderError('OPAY', `${json.code ?? res.status}: ${json.message ?? text}`);
    }
    return json;
  }

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    const body = {
      country: 'NG',
      reference: input.reference,
      amount: { total: input.amountKobo, currency: input.currency },
      returnUrl: input.callbackUrl,
      callbackUrl: `${env.NEXT_PUBLIC_APP_URL}/api/payments/opay/webhook`,
      cancelUrl: input.callbackUrl,
      displayName: 'Fadiva',
      expireAt: 30,
      userInfo: {
        userEmail: input.customer.email,
        userName: input.customer.name,
        userMobile: input.customer.phone ?? '',
      },
      productList: [
        {
          productId: input.orderNumber,
          name: `Fadiva order ${input.orderNumber}`,
          quantity: 1,
          price: input.amountKobo,
        },
      ],
    };
    const json = await this.post<{ reference: string; orderNo: string; cashierUrl: string }>(
      CREATE_PATH,
      body,
      // create is authorised with the public key
      env.OPAY_PUBLIC_KEY,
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

  async verify(reference: string): Promise<VerifyPaymentResult> {
    const body = { country: 'NG', reference };
    const bodyJson = JSON.stringify(body);
    const json = await this.post<{
      status: string;
      amount?: { total: number; currency: string };
      orderNo?: string;
      transactionId?: string;
    }>(STATUS_PATH, body, signature(bodyJson));

    return {
      status: mapStatus(json.data?.status),
      amountPaidKobo: json.data?.amount?.total ?? null,
      currency: json.data?.amount?.currency ?? null,
      providerTransactionId: json.data?.transactionId ?? json.data?.orderNo ?? null,
      raw: json,
    };
  }

  async handleWebhook(input: WebhookInput): Promise<WebhookParseResult> {
    let parsed: {
      payload?: Record<string, unknown>;
      sha512?: string;
      type?: string;
    };
    try {
      parsed = JSON.parse(input.rawBody);
    } catch {
      return invalid('opay: unparseable body');
    }

    const payload = parsed.payload ?? {};
    const expected = createHmac('sha512', env.OPAY_PRIVATE_KEY)
      .update(JSON.stringify(payload))
      .digest('hex');
    const provided = String(parsed.sha512 ?? input.headers.get('authorization') ?? '').replace(
      /^Bearer\s+/i,
      '',
    );
    const signatureValid = safeEqualHex(expected, provided);

    const reference =
      (payload.reference as string | undefined) ??
      (payload.merchantReference as string | undefined) ??
      null;

    return {
      signatureValid,
      eventId:
        (payload.transactionId as string | undefined) ??
        `opay:${reference ?? 'unknown'}:${sha256Hex(input.rawBody)}`,
      reference,
      status: mapStatus(payload.status as string | undefined),
      amountPaidKobo:
        typeof (payload.amount as { total?: number } | undefined)?.total === 'number'
          ? ((payload.amount as { total: number }).total)
          : null,
      providerTransactionId: (payload.transactionId as string | undefined) ?? null,
      raw: parsed,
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

function invalid(reason: string): WebhookParseResult {
  return {
    signatureValid: false,
    eventId: `opay:invalid:${sha256Hex(reason + Date.now())}`,
    reference: null,
    status: 'FAILED',
    amountPaidKobo: null,
    providerTransactionId: null,
    raw: { reason },
  };
}

// Surface the active environment for logging/telemetry.
export const OPAY_ACTIVE_ENV = isLivePayments ? 'LIVE' : 'SANDBOX';
