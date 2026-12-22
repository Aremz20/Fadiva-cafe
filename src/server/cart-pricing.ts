import 'server-only';
import type { Prisma, Section } from '@prisma/client';
import type { CartItemInput } from '@/lib/checkout-schema';
import { prisma } from '@/lib/prisma';
import type { OrderLineInput } from '@/lib/order-total';
import { sectionSlug } from '@/server/catalog';

/**
 * The one place that turns "product id + option ids + quantity" into prices.
 * Checkout uses it to build the order; the cart uses it to refresh what the
 * browser remembered. Nothing the client says about money is ever read.
 */
export interface SelectedOptionSnapshot {
  optionId: string;
  optionName: string;
  valueId: string;
  valueLabel: string;
  priceDeltaKobo: number;
}

const productInclude = {
  category: { select: { isActive: true } },
  options: {
    orderBy: { sortOrder: 'asc' },
    include: { values: { orderBy: { sortOrder: 'asc' } } },
  },
} satisfies Prisma.ProductInclude;
type PricedProduct = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

export interface PricedLine {
  ok: true;
  product: PricedProduct;
  section: Section;
  quantity: number;
  optionsTotalKobo: number;
  selectedOptions: SelectedOptionSnapshot[];
  /** Units that can still be sold, or null when stock is not tracked. */
  available: number | null;
}
export interface RejectedLine {
  ok: false;
  reason: 'gone' | 'unavailable' | 'options_changed' | 'out_of_stock';
  message: string;
  available?: number;
}
export type LineResult = PricedLine | RejectedLine;

export function sellableStock(p: { trackInventory: boolean; stockOnHand: number; stockReserved: number }): number | null {
  return p.trackInventory ? Math.max(0, p.stockOnHand - p.stockReserved) : null;
}

export async function priceItems(items: readonly CartItemInput[]): Promise<LineResult[]> {
  const products = await prisma.product.findMany({
    where: { id: { in: [...new Set(items.map((i) => i.productId))] } },
    include: productInclude,
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  // The same product can sit on several lines (different options). Stock is
  // shared between them, so count down as we go.
  const remaining = new Map<string, number>();

  return items.map((item): LineResult => {
    const product = byId.get(item.productId);
    if (!product) return { ok: false, reason: 'gone', message: 'An item in your cart is no longer sold.' };
    if (!product.isAvailable || !product.category.isActive) {
      return { ok: false, reason: 'unavailable', message: `"${product.name}" is currently unavailable.` };
    }

    const chosen = new Set(item.optionValueIds);
    const selectedOptions: SelectedOptionSnapshot[] = [];
    let optionsTotalKobo = 0;

    for (const option of product.options) {
      const picks = option.values.filter((v) => chosen.has(v.id));
      const minimum = option.required ? Math.max(1, option.minSelect) : picks.length > 0 ? option.minSelect : 0;
      if (picks.length < minimum) {
        return { ok: false, reason: 'options_changed', message: `Choose ${option.name} for "${product.name}".` };
      }
      if (picks.length > option.maxSelect) {
        return {
          ok: false,
          reason: 'options_changed',
          message: `Too many choices for ${option.name} on "${product.name}".`,
        };
      }
      for (const value of picks) {
        if (!value.isAvailable) {
          return {
            ok: false,
            reason: 'options_changed',
            message: `"${value.label}" is unavailable for "${product.name}".`,
          };
        }
        chosen.delete(value.id);
        optionsTotalKobo += value.priceDeltaKobo;
        selectedOptions.push({
          optionId: option.id,
          optionName: option.name,
          valueId: value.id,
          valueLabel: value.label,
          priceDeltaKobo: value.priceDeltaKobo,
        });
      }
    }
    // Anything left over is an option that no longer exists. Dropping it
    // silently would charge a different price from the one on screen.
    if (chosen.size > 0) {
      return {
        ok: false,
        reason: 'options_changed',
        message: `The choices for "${product.name}" have changed. Please pick them again.`,
      };
    }

    const available = sellableStock(product);
    if (available != null) {
      const left = remaining.get(product.id) ?? available;
      if (left < item.quantity) {
        return {
          ok: false,
          reason: 'out_of_stock',
          available: left,
          message: left > 0 ? `Only ${left} of "${product.name}" left in stock.` : `"${product.name}" is sold out.`,
        };
      }
      remaining.set(product.id, left - item.quantity);
    }

    return {
      ok: true,
      product,
      section: product.section,
      quantity: item.quantity,
      optionsTotalKobo,
      selectedOptions,
      available,
    };
  });
}

export function toOrderLine(line: PricedLine): OrderLineInput {
  return {
    section: sectionSlug(line.section),
    unitPriceKobo: line.product.priceKobo,
    quantity: line.quantity,
    optionsTotalKobo: line.optionsTotalKobo,
  };
}
