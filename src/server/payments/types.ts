/**
 * Payment provider abstraction.
 *
 * The checkout UI and order logic never import a concrete provider — they go
 * through `getPaymentProvider(kind)` and this interface. Adding a third
 * processor is a new file implementing `PaymentProvider` plus one line in
 * registry.ts.
 *
 * Golden rules enforced by the caller (service.ts):
 *  - A client redirect NEVER marks an order paid. Only a server-side `verify()`
 *    call does, and only after reference, currency and amount are checked.
 *  - A webhook is a hint to call verify(), never proof of payment by itself.
 */

export type PaymentProviderKind = 'OPAY' | 'MONNIFY';
export const PAYMENT_PROVIDER_KINDS: readonly PaymentProviderKind[] = ['OPAY', 'MONNIFY'];

/** REVERSED = money went back to the customer (refund, reversal, chargeback). */
export type NormalizedPaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'ABANDONED' | 'REVERSED';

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

/** Both identifiers, so each provider can use the one its API actually takes. */
export interface VerifyPaymentInput {
  reference: string;
  providerTransactionId: string | null;
}

export interface VerifyPaymentResult {
  status: NormalizedPaymentStatus;
  /** Our reference as echoed by the provider, when it does. */
  reference: string | null;
  /** Amount the provider says was actually paid, in kobo. */
  amountPaidKobo: number | null;
  currency: string | null;
  providerTransactionId: string | null;
  /** Not paid, and the hosted page will not take another try, so open a new one. */
  checkoutSpent?: boolean;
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
  /** A refund the provider could not complete. */
  refundFailed?: boolean;
  raw: unknown;
}

export interface PaymentProvider {
  readonly kind: PaymentProviderKind;
  /** True when all required credentials for the active PAYMENT_ENV are present. */
  isConfigured(): boolean;
  initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult>;
  verify(input: VerifyPaymentInput): Promise<VerifyPaymentResult>;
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
