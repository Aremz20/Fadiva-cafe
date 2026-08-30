'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SectionSlug } from './sections';

export interface CartSelectedOption {
  optionId: string;
  optionName: string;
  valueId: string;
  valueLabel: string;
  priceDeltaKobo: number;
}

export interface CartLine {
  /** Stable key: productId + sorted selected value ids. */
  key: string;
  productId: string;
  slug: string;
  section: SectionSlug;
  name: string;
  imageUrl?: string | null;
  unitPriceKobo: number;
  optionsTotalKobo: number; // per unit
  selectedOptions: CartSelectedOption[];
  quantity: number;
  /** For supermarket lines that cap at stock-on-hand. */
  maxQuantity?: number;
}

export function makeLineKey(productId: string, options: CartSelectedOption[]): string {
  const ids = options
    .map((o) => o.valueId)
    .sort()
    .join(',');
  return ids ? `${productId}::${ids}` : productId;
}

interface CartState {
  lines: CartLine[];
  addLine: (line: Omit<CartLine, 'key'> & { key?: string }) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  clear: () => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      addLine: (input) =>
        set((state) => {
          const key = input.key ?? makeLineKey(input.productId, input.selectedOptions);
          const existing = state.lines.find((l) => l.key === key);
          if (existing) {
            return {
              lines: state.lines.map((l) =>
                l.key === key
                  ? { ...l, quantity: clampQty(l.quantity + input.quantity, l.maxQuantity) }
                  : l,
              ),
            };
          }
          return {
            lines: [...state.lines, { ...input, key, quantity: clampQty(input.quantity, input.maxQuantity) }],
          };
        }),
      setQuantity: (key, quantity) =>
        set((state) => ({
          lines:
            quantity <= 0
              ? state.lines.filter((l) => l.key !== key)
              : state.lines.map((l) =>
                  l.key === key ? { ...l, quantity: clampQty(quantity, l.maxQuantity) } : l,
                ),
        })),
      removeLine: (key) => set((state) => ({ lines: state.lines.filter((l) => l.key !== key) })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'fadiva-cart-v1' },
  ),
);

function clampQty(q: number, max?: number): number {
  const floored = Math.max(1, Math.floor(q));
  return max && max > 0 ? Math.min(floored, max) : floored;
}

// ---- Derived selectors (pure; call with useCart(selector) or on a snapshot) ----

export function lineTotalKobo(line: CartLine): number {
  return (line.unitPriceKobo + line.optionsTotalKobo) * line.quantity;
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.quantity, 0);
}

export function cartSubtotalKobo(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + lineTotalKobo(l), 0);
}

export function sectionSubtotals(lines: CartLine[]): Record<SectionSlug, number> {
  const acc: Record<SectionSlug, number> = { supermarket: 0, cafe: 0, restaurant: 0 };
  for (const l of lines) acc[l.section] += lineTotalKobo(l);
  return acc;
}
