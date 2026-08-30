'use client';

import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ProductImage } from '@/components/brand/product-art';
import { QuantityStepper } from '@/components/catalog/quantity-stepper';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/primitives';
import {
  cartSubtotalKobo,
  lineTotalKobo,
  sectionSubtotals,
  useCart,
} from '@/lib/cart-store';
import { formatNaira } from '@/lib/money';
import { SECTION_META, SECTION_SLUGS, isFoodSection } from '@/lib/sections';

export function CartView() {
  const { lines, setQuantity, removeLine } = useCart();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="py-20 text-center text-muted">Loading your cart…</div>;

  if (lines.length === 0) {
    return (
      <div className="rounded-card border border-border bg-surface-2 p-12 text-center">
        <p className="text-lg">Your cart is empty</p>
        <p className="mt-1 text-sm text-muted">Add items from any section — they share one checkout.</p>
        <div className="mt-6 flex justify-center gap-3">
          {SECTION_SLUGS.map((s) => (
            <Link key={s} href={`/${s}`} className={buttonClass({ variant: 'outline', size: 'sm' })}>
              {SECTION_META[s].label}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  const subtotals = sectionSubtotals(lines);
  const subtotal = cartSubtotalKobo(lines);
  const hasFood = lines.some((l) => isFoodSection(l.section));

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-8">
        {SECTION_SLUGS.filter((s) => lines.some((l) => l.section === s)).map((s) => (
          <section key={s}>
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl">{SECTION_META[s].label}</h2>
              <span className="text-sm text-muted">{formatNaira(subtotals[s])}</span>
            </div>
            <div className="mt-3 space-y-3">
              {lines
                .filter((l) => l.section === s)
                .map((line) => (
                  <Card key={line.key} className="flex gap-4 p-3">
                    <Link href={`/${line.section}/${line.slug}`} className="w-20 shrink-0">
                      <ProductImage
                        name={line.name}
                        section={line.section}
                        imageUrl={line.imageUrl}
                        sizes="80px"
                      />
                    </Link>
                    <div className="flex flex-1 flex-col">
                      <div className="flex justify-between gap-2">
                        <Link
                          href={`/${line.section}/${line.slug}`}
                          className="font-medium hover:text-accent"
                        >
                          {line.name}
                        </Link>
                        <span className="font-medium tabular-nums">
                          {formatNaira(lineTotalKobo(line))}
                        </span>
                      </div>
                      {line.selectedOptions.length > 0 && (
                        <p className="mt-0.5 text-xs text-muted">
                          {line.selectedOptions.map((o) => o.valueLabel).join(', ')}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-muted">
                        {formatNaira(line.unitPriceKobo + line.optionsTotalKobo)} each
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-2">
                        <QuantityStepper
                          value={line.quantity}
                          onChange={(q) => setQuantity(line.key, q)}
                          max={line.maxQuantity}
                        />
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="inline-flex items-center gap-1 text-xs text-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                  </Card>
                ))}
            </div>
          </section>
        ))}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card className="p-5">
          <h2 className="text-lg">Order summary</h2>
          <dl className="mt-4 space-y-2 text-sm">
            {SECTION_SLUGS.filter((s) => subtotals[s] > 0).map((s) => (
              <div key={s} className="flex justify-between text-muted">
                <dt>{SECTION_META[s].label} subtotal</dt>
                <dd>{formatNaira(subtotals[s])}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-medium">
              <dt>Subtotal</dt>
              <dd>{formatNaira(subtotal)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted">
            Packaging {hasFood ? '' : '(food orders only) '}and delivery fees are calculated at
            checkout. Prices are subject to change.
          </p>
          <Link href="/checkout" className={buttonClass({ size: 'lg', className: 'mt-5 w-full' })}>
            Checkout
          </Link>
        </Card>
      </aside>
    </div>
  );
}
