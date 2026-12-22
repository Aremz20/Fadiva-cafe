'use client';

import { useRouter } from 'next/navigation';
import { Loader2, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { refreshCart } from '@/app/(storefront)/checkout/actions';
import { Button } from '@/components/ui/button';
import { useCart } from '@/lib/cart-store';

export interface ReorderItem {
  productId: string;
  quantity: number;
  optionValueIds: string[];
}

/** Puts a past order back in the cart at today's prices, leaving out what is no longer sold. */
export function ReorderButton({ items }: { items: ReorderItem[] }) {
  const router = useRouter();
  const addLine = useCart((s) => s.addLine);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function reorder() {
    setBusy(true);
    setMessage(null);
    const lines = await refreshCart(items).catch(() => null);
    const usable = lines?.flatMap((l) => (l.ok ? [l.line] : [])) ?? [];
    setBusy(false);
    if (!lines) return setMessage('We could not check those items. Please try again.');
    if (usable.length === 0) return setMessage('None of these items are available right now.');
    usable.forEach(addLine);
    if (usable.length === items.length) return router.push('/cart');
    setMessage(
      `${usable.length} of ${items.length} items added. The rest are unavailable or their options have changed.`,
    );
  }

  return (
    <div>
      <Button variant="outline" onClick={reorder} disabled={busy}>
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        )}
        Order these again
      </Button>
      {message && (
        <p role="status" className="mt-2 text-sm text-muted">
          {message}
        </p>
      )}
    </div>
  );
}
