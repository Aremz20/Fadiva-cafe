import 'server-only';
import { MonnifyProvider } from './monnify';
import { OpayProvider } from './opay';
import type { PaymentProvider, PaymentProviderKind } from './types';

const providers: Record<PaymentProviderKind, PaymentProvider> = {
  OPAY: new OpayProvider(),
  MONNIFY: new MonnifyProvider(),
};

export function getPaymentProvider(kind: PaymentProviderKind): PaymentProvider {
  return providers[kind];
}

/** Providers whose credentials are fully present for the active PAYMENT_ENV. */
export function configuredProviders(): PaymentProviderKind[] {
  return (Object.keys(providers) as PaymentProviderKind[]).filter((k) =>
    providers[k].isConfigured(),
  );
}
