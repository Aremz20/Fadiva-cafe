'use client';

import { ChevronRight, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { startPayment } from '@/app/(storefront)/checkout/payment/actions';
import type { PaymentProviderKind } from '@/server/payments/types';

const METHODS: { kind: PaymentProviderKind; name: string; blurb: string }[] = [
  { kind: 'OPAY', name: 'OPay', blurb: 'Card, bank transfer or OPay wallet' },
  { kind: 'MONNIFY', name: 'Moniepoint', blurb: 'Card, bank transfer or USSD' },
];

export function PaymentMethodPicker({
  token,
  available,
  mocked,
}: {
  token: string;
  available: PaymentProviderKind[];
  mocked: boolean;
}) {
  const [pending, setPending] = useState<PaymentProviderKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pressing Back from the provider can bring this page back exactly as it was
  // left: buttons disabled, spinner running.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setPending(null);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  async function choose(kind: PaymentProviderKind) {
    setError(null);
    setPending(kind);
    try {
      const result = await startPayment(token, kind);
      if (result.ok) {
        window.location.assign(result.url);
        return; // stay in the loading state until the provider's page opens
      }
      setError(result.error);
    } catch {
      setError('Your connection dropped. You have not been charged. Please try again.');
    }
    setPending(null);
  }

  return (
    <div>
      {mocked && (
        <p className="mb-4 rounded-card border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
          Test mode: payments are simulated on this computer and no money moves.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {METHODS.filter((m) => available.includes(m.kind)).map((m) => (
          <button
            key={m.kind}
            type="button"
            disabled={pending !== null}
            aria-busy={pending === m.kind}
            onClick={() => choose(m.kind)}
            className="flex min-h-[72px] items-center justify-between gap-3 rounded-card border border-border p-4 text-left transition-colors hover:border-accent disabled:cursor-wait disabled:opacity-60"
          >
            <span>
              <span className="block font-medium">{m.name}</span>
              <span className="mt-0.5 block text-sm text-muted">
                {pending === m.kind ? 'Opening secure payment page…' : m.blurb}
              </span>
            </span>
            {pending === m.kind ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin text-accent" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-card border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
