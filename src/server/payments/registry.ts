import 'server-only';
import { paymentsMockEnabled } from '@/env';
import { MockPaymentProvider } from './mock';
import { MonnifyProvider } from './monnify';
import { OpayProvider } from './opay';
import type { PaymentProvider, PaymentProviderKind } from './types';

const real: Record<PaymentProviderKind, PaymentProvider> = {
  OPAY: new OpayProvider(),
  MONNIFY: new MonnifyProvider(),
};

const mock: Record<PaymentProviderKind, PaymentProvider> = {
  OPAY: new MockPaymentProvider('OPAY'),
  MONNIFY: new MockPaymentProvider('MONNIFY'),
};

export function getPaymentProvider(kind: PaymentProviderKind): PaymentProvider {
  return paymentsMockEnabled ? mock[kind] : real[kind];
}

/** Providers usable right now: mock exposes both; otherwise creds must be present. */
export function configuredProviders(): PaymentProviderKind[] {
  if (paymentsMockEnabled) return ['OPAY', 'MONNIFY'];
  return (Object.keys(real) as PaymentProviderKind[]).filter((k) => real[k].isConfigured());
}

export const paymentsAreMocked = paymentsMockEnabled;
