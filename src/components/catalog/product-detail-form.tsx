'use client';

import { Check, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatNaira } from '@/lib/money';
import { useCart, type CartSelectedOption } from '@/lib/cart-store';
import type { SectionSlug } from '@/lib/sections';
import { QuantityStepper } from './quantity-stepper';

export interface DetailOptionValue {
  id: string;
  label: string;
  priceDeltaKobo: number;
  isDefault: boolean;
  isAvailable: boolean;
}
export interface DetailOption {
  id: string;
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: DetailOptionValue[];
}
export interface DetailProduct {
  id: string;
  slug: string;
  name: string;
  section: SectionSlug;
  priceKobo: number;
  imageUrl: string | null;
  /** Units left to sell, or null when stock isn't tracked. */
  available: number | null;
  options: DetailOption[];
}

export function ProductDetailForm({ product }: { product: DetailProduct }) {
  const addLine = useCart((s) => s.addLine);
  const soldOut = product.available === 0;
  const maxQty = product.available ?? undefined;

  // selected[optionId] = Set<valueId>
  const [selected, setSelected] = useState<Record<string, Set<string>>>(() => {
    const init: Record<string, Set<string>> = {};
    for (const opt of product.options) {
      const set = new Set<string>();
      for (const v of opt.values) if (v.isDefault && v.isAvailable) set.add(v.id);
      init[opt.id] = set;
    }
    return init;
  });
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  function toggle(opt: DetailOption, valueId: string) {
    setSelected((prev) => {
      const current = new Set(prev[opt.id] ?? []);
      if (opt.maxSelect <= 1) {
        const wasChosen = current.has(valueId);
        current.clear();
        // An optional single choice can be taken back by tapping it again.
        if (!wasChosen || opt.required) current.add(valueId);
      } else if (current.has(valueId)) {
        current.delete(valueId);
      } else if (current.size < opt.maxSelect) {
        current.add(valueId);
      }
      return { ...prev, [opt.id]: current };
    });
  }

  const { selectedOptions, optionsTotalKobo, missingRequired } = useMemo(() => {
    const chosen: CartSelectedOption[] = [];
    let total = 0;
    let missing = false;
    for (const opt of product.options) {
      const ids = selected[opt.id] ?? new Set<string>();
      if (opt.required && ids.size < Math.max(1, opt.minSelect)) missing = true;
      for (const v of opt.values) {
        if (ids.has(v.id)) {
          chosen.push({
            optionId: opt.id,
            optionName: opt.name,
            valueId: v.id,
            valueLabel: v.label,
            priceDeltaKobo: v.priceDeltaKobo,
          });
          total += v.priceDeltaKobo;
        }
      }
    }
    return { selectedOptions: chosen, optionsTotalKobo: total, missingRequired: missing };
  }, [product.options, selected]);

  const unitTotal = product.priceKobo + optionsTotalKobo;

  function handleAdd() {
    addLine({
      productId: product.id,
      slug: product.slug,
      section: product.section,
      name: product.name,
      imageUrl: product.imageUrl,
      unitPriceKobo: product.priceKobo,
      optionsTotalKobo,
      selectedOptions,
      quantity,
      maxQuantity: maxQty,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  }

  return (
    <div className="space-y-6">
      {product.options.map((opt) => (
        <fieldset key={opt.id}>
          <legend className="text-sm font-medium">
            {opt.name}
            {opt.required && <span className="ml-1 text-danger">*</span>}
            {opt.maxSelect > 1 && (
              <span className="ml-2 text-xs font-normal text-muted">choose up to {opt.maxSelect}</span>
            )}
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {opt.values.map((v) => {
              const checked = (selected[opt.id] ?? new Set()).has(v.id);
              return (
                <label
                  key={v.id}
                  className={`flex min-h-11 cursor-pointer items-center justify-between rounded-card border px-3 py-2.5 text-sm focus-within:ring-2 focus-within:ring-accent ${
                    checked ? 'border-accent bg-brand/20' : 'border-border hover:border-accent/50'
                  } ${!v.isAvailable ? 'pointer-events-none opacity-40' : ''}`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type={opt.maxSelect <= 1 && opt.required ? 'radio' : 'checkbox'}
                      name={opt.id}
                      className="accent-foreground"
                      checked={checked}
                      disabled={!v.isAvailable}
                      onChange={() => toggle(opt, v.id)}
                    />
                    {v.label}
                    {!v.isAvailable && <span className="text-xs text-muted">(unavailable)</span>}
                  </span>
                  {v.priceDeltaKobo > 0 && (
                    <span className="text-muted">+{formatNaira(v.priceDeltaKobo, { decimals: false })}</span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="flex flex-wrap items-center gap-4">
        <QuantityStepper value={quantity} onChange={setQuantity} max={maxQty || undefined} label={product.name} />
        <div className="text-lg font-medium">{formatNaira(unitTotal * quantity)}</div>
      </div>

      {soldOut ? (
        <Button disabled className="w-full sm:w-auto">Sold out</Button>
      ) : added ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" className="w-full sm:w-auto" onClick={handleAdd}>
            <Check className="h-4 w-4" /> Added — add another
          </Button>
          <Link
            href="/cart"
            className="inline-flex h-11 items-center gap-2 rounded-card bg-brand px-5 text-sm font-semibold text-brand-fg hover:bg-brand/80"
          >
            <ShoppingBag className="h-4 w-4" /> Go to cart
          </Link>
        </div>
      ) : (
        <Button
          className="w-full sm:w-auto"
          disabled={missingRequired}
          onClick={handleAdd}
          title={missingRequired ? 'Choose the required options first' : undefined}
        >
          <ShoppingBag className="h-4 w-4" />
          Add to cart · {formatNaira(unitTotal * quantity)}
        </Button>
      )}
      {missingRequired && (
        <p className="text-sm text-danger">Choose the options marked * first.</p>
      )}
    </div>
  );
}
