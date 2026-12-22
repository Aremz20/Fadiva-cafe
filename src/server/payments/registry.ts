import 'server-only';
import { paymentsMockEnabled } from '@/env';
import { MockPaymentProvider } from './mock';
import { MonnifyProvider } from './monnify';
import { OpayProvider } from './opay';
import { PAYMENT_PROVIDER_KINDS, type PaymentProvider, type PaymentProviderKind } from './types';

const real: Record<PaymentProviderKind, PaymentProvider> = {
  OPAY: new OpayProvider(),
  MONNIFY: new MonnifyProvider(),
};

// Built only when allowed, so production never even constructs a mock.
const mock: Record<PaymentProviderKind, PaymentProvider> | null = paymentsMockEnabled
  ? { OPAY: new MockPaymentProvider('OPAY'), MONNIFY: new MockPaymentProvider('MONNIFY') }
  : null;

export function getPaymentProvider(kind: PaymentProviderKind): PaymentProvider {
  return (mock ?? real)[kind];
}

/** Providers usable right now: mock exposes both; otherwise creds must be present. */
export function configuredProviders(): PaymentProviderKind[] {
  return PAYMENT_PROVIDER_KINDS.filter((k) => getPaymentProvider(k).isConfigured());
}

export const paymentsAreMocked = mock !== null;
