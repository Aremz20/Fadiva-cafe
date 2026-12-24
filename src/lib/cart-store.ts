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
  /** For lines that cap at the stock left. */
  maxQuantity?: number;
}

/** The checkout server accepts at most this many of one line. */
export const MAX_LINE_QUANTITY = 99;

export function makeLineKey(productId: string, options: readonly Pick<CartSelectedOption, 'valueId'>[]): string {
  const ids = options
    .map((o) => o.valueId)
    .sort()
    .join(',');
  return ids ? `${productId}::${ids}` : productId;
}

type NewLine = Omit<CartLine, 'key'>;

interface CartState {
  lines: CartLine[];
  addLine: (line: NewLine) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  /** Swap in lines that were just re-priced by the server. */
  replaceLines: (lines: NewLine[]) => void;
  clear: () => void;
}

export function clampQty(q: number, max?: number): number {
  const whole = Math.max(1, Math.floor(Number.isFinite(q) ? q : 1));
  return Math.min(whole, MAX_LINE_QUANTITY, max && max > 0 ? max : MAX_LINE_QUANTITY);
}

export function withKey(line: NewLine): CartLine {
  return {
    ...line,
    key: makeLineKey(line.productId, line.selectedOptions),
    quantity: clampQty(line.quantity, line.maxQuantity),
  };
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      addLine: (input) =>
        set((state) => {
          const added = withKey(input);
          const existing = state.lines.find((l) => l.key === added.key);
          if (!existing) return { lines: [...state.lines, added] };
          // The product page just gave us today's price and stock: keep those.
          const merged = { ...added, quantity: clampQty(existing.quantity + input.quantity, input.maxQuantity) };
          return { lines: state.lines.map((l) => (l.key === added.key ? merged : l)) };
        }),
      setQuantity: (key, quantity) =>
        set((state) => ({
          lines:
            quantity <= 0
              ? state.lines.filter((l) => l.key !== key)
              : state.lines.map((l) => (l.key === key ? { ...l, quantity: clampQty(quantity, l.maxQuantity) } : l)),
        })),
      removeLine: (key) => set((state) => ({ lines: state.lines.filter((l) => l.key !== key) })),
      replaceLines: (lines) => set({ lines: lines.map(withKey) }),
      clear: () => set({ lines: [] }),
    }),
    { name: 'fadiva-cart-v1' },
  ),
);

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
  const acc: Record<SectionSlug, number> = { supermarket: 0, cafe: 0, bakery: 0, restaurant: 0 };
  for (const l of lines) acc[l.section] += lineTotalKobo(l);
  return acc;
}

/** What we send to the server: ids and quantities, never prices. */
export function toCartItems(lines: readonly CartLine[]) {
  return lines.map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
    optionValueIds: l.selectedOptions.map((o) => o.valueId),
  }));
}
