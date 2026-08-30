/**
 * Payment provider abstraction.
 *
 * The checkout UI and order logic never import a concrete provider — they go
 * through `getPaymentProvider(kind)` and this interface. Adding a third
 * processor is a new file implementing `PaymentProvider` plus one line in
 * registry.ts.
 *
 * Golden rules enforced by the callers (see process-payment-event.ts):
 *  - A client redirect NEVER marks an order paid. Only a webhook or an explicit
 *    server-side `verify()` call does, and only after the amount is checked.
 *  - Webhook handling is idempotent (PaymentWebhookEvent unique key).
 */

export type PaymentProviderKind = 'OPAY' | 'MONNIFY';

export type NormalizedPaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'ABANDONED';

export interface PaymentCustomer {
  name: string;
  email: string;
  phone?: string;
}

export interface InitiatePaymentInput {
  /** Our unique reference; also the PaymentTransaction.providerReference. */
  reference: string;
  orderNumber: string;
  amountKobo: number;
  currency: 'NGN';
  customer: PaymentCustomer;
  /** Browser return URL after the hosted checkout (NOT trusted to confirm payment). */
  callbackUrl: string;
}

export interface InitiatePaymentResult {
  /** Provider's own id/reference where available; falls back to our reference. */
  providerReference: string;
  providerTransactionId: string | null;
  checkoutUrl: string;
  raw: unknown;
}

export interface VerifyPaymentResult {
  status: NormalizedPaymentStatus;
  /** Amount the provider says was actually paid, in kobo. */
  amountPaidKobo: number | null;
  currency: string | null;
  providerTransactionId: string | null;
  raw: unknown;
}

export interface WebhookInput {
  /** Raw, unparsed request body — required for signature verification. */
  rawBody: string;
  headers: Headers;
}

export interface WebhookParseResult {
  signatureValid: boolean;
  /** Stable idempotency key for PaymentWebhookEvent. */
  eventId: string;
  /** Our reference, used to locate the PaymentTransaction. */
  reference: string | null;
  status: NormalizedPaymentStatus;
  amountPaidKobo: number | null;
  providerTransactionId: string | null;
  raw: unknown;
}

export interface PaymentProvider {
  readonly kind: PaymentProviderKind;
  /** True when all required credentials for the active PAYMENT_ENV are present. */
  isConfigured(): boolean;
  initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verify(reference: string): Promise<VerifyPaymentResult>;
  /** Verify signature + normalise a webhook payload. Does NOT touch the DB. */
  handleWebhook(input: WebhookInput): Promise<WebhookParseResult>;
}

export class PaymentProviderError extends Error {
  constructor(
    public readonly provider: PaymentProviderKind,
    message: string,
    public override readonly cause?: unknown,
  ) {
    super(`[${provider}] ${message}`);
    this.name = 'PaymentProviderError';
  }
}
