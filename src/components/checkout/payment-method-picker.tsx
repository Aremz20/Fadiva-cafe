'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { startPayment } from '@/app/(storefront)/checkout/payment/actions';
import type { PaymentProviderKind } from '@/server/payments/types';

const METHODS: { kind: PaymentProviderKind; name: string; blurb: string }[] = [
  { kind: 'OPAY', name: 'OPay', blurb: 'Card, bank transfer, OPay wallet' },
  { kind: 'MONNIFY', name: 'Moniepoint', blurb: 'Card, bank transfer, USSD' },
];

export function PaymentMethodPicker({
  orderNumber,
  available,
  mocked,
}: {
  orderNumber: string;
  available: PaymentProviderKind[];
  mocked: boolean;
}) {
  const [pending, setPending] = useState<PaymentProviderKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(kind: PaymentProviderKind) {
    setError(null);
    setPending(kind);
    const result = await startPayment(orderNumber, kind);
    if (!result.ok) {
      setError(result.error);
      setPending(null);
      return;
    }
    window.location.href = result.checkoutUrl;
  }

  return (
    <div>
      {mocked && (
        <p className="mb-4 rounded-card border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
          Simulated payments are on (<code>PAYMENTS_MOCK=1</code>). You&apos;ll land on a test
          checkout page — no real money moves. Set real sandbox credentials and unset the flag to
          use live OPay / Monnify sandboxes.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {METHODS.map((m) => {
          const enabled = available.includes(m.kind);
          return (
            <button
              key={m.kind}
              type="button"
              disabled={!enabled || pending !== null}
              onClick={() => choose(m.kind)}
              className={`rounded-card border p-4 text-left transition-colors ${
                enabled
                  ? 'border-border hover:border-accent'
                  : 'border-border opacity-40'
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                {pending === m.kind && <Loader2 className="h-4 w-4 animate-spin" />}
                {m.name}
              </span>
              <span className="mt-1 block text-xs text-muted">
                {enabled ? m.blurb : 'Not configured'}
              </span>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  );
}
