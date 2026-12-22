'use client';

import { Loader2 } from 'lucide-react';
import { useTransition } from 'react';
import { decideMockPayment, type MockDecision } from '@/app/(storefront)/checkout/mock/actions';
import { Button } from '@/components/ui/button';
import type { PaymentProviderKind } from '@/server/payments/types';

export function MockCheckout({
  provider,
  reference,
}: {
  provider: PaymentProviderKind;
  reference: string;
}) {
  const [pending, startTransition] = useTransition();

  function decide(decision: MockDecision) {
    startTransition(() => decideMockPayment(provider, reference, decision));
  }

  return (
    <div className="space-y-2">
      <Button className="w-full" disabled={pending} onClick={() => decide('success')}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Pay successfully
      </Button>
      <Button variant="outline" className="w-full" disabled={pending} onClick={() => decide('fail')}>
        Simulate failed payment
      </Button>
      <Button variant="outline" className="w-full" disabled={pending} onClick={() => decide('underpay')}>
        Simulate wrong amount
      </Button>
      <Button variant="ghost" className="w-full" disabled={pending} onClick={() => decide('abandon')}>
        Abandon
      </Button>
    </div>
  );
}
