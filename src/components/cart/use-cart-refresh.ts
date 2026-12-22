'use client';

import { useCallback, useEffect, useState } from 'react';
import { refreshCart, type RefreshedLine } from '@/app/(storefront)/checkout/actions';
import { formatNaira } from '@/lib/money';
import { toCartItems, useCart, type CartLine } from '@/lib/cart-store';

/**
 * Bring the saved cart up to date with the shop: today's prices, what is still
 * sold, and how many are left. Returns plain sentences about what changed.
 */
export function mergeRefreshed(
  lines: readonly CartLine[],
  fresh: readonly RefreshedLine[],
): { lines: Omit<CartLine, 'key'>[]; notices: string[] } {
  const next: Omit<CartLine, 'key'>[] = [];
  const notices: string[] = [];
  lines.forEach((line, i) => {
    const result = fresh[i];
    if (!result) {
      next.push(line);
    } else if (result.ok) {
      const before = line.unitPriceKobo + line.optionsTotalKobo;
      const after = result.line.unitPriceKobo + result.line.optionsTotalKobo;
      if (before !== after) notices.push(`${line.name} is now ${formatNaira(after)} each (was ${formatNaira(before)}).`);
      next.push(result.line);
    } else if (result.reason === 'out_of_stock' && result.available) {
      notices.push(`Only ${result.available} of ${line.name} left, so we changed your quantity.`);
      next.push({ ...line, quantity: result.available, maxQuantity: result.available });
    } else {
      notices.push(`${result.message} We took it out of your cart.`);
    }
  });
  return { lines: next, notices };
}

export function useCartRefresh() {
  const [ready, setReady] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    const lines = useCart.getState().lines;
    if (lines.length === 0) return;
    const fresh = await refreshCart(toCartItems(lines)).catch(() => null);
    // Ignore the answer if the customer changed the cart while we waited.
    if (!fresh || useCart.getState().lines !== lines) return;
    const merged = mergeRefreshed(lines, fresh);
    useCart.getState().replaceLines(merged.lines);
    if (merged.notices.length > 0) setNotices(merged.notices);
  }, []);

  useEffect(() => {
    setReady(true); // localStorage is readable now; before this, server and browser must match
    void refresh();
  }, [refresh]);

  return { ready, notices, refresh, dismiss: () => setNotices([]) };
}
