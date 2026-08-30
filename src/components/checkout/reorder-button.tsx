'use client';

import { useRouter } from 'next/navigation';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { makeLineKey, useCart, type CartSelectedOption } from '@/lib/cart-store';
import type { SectionSlug } from '@/lib/sections';

export interface ReorderLine {
  productId: string;
  slug: string;
  section: SectionSlug;
  name: string;
  unitPriceKobo: number;
  optionsTotalKobo: number;
  quantity: number;
  available: boolean;
  maxQuantity?: number;
  selectedOptions: CartSelectedOption[];
}

export function ReorderButton({ lines }: { lines: ReorderLine[] }) {
  const router = useRouter();
  const addLine = useCart((s) => s.addLine);
  const [done, setDone] = useState(false);

  const available = lines.filter((l) => l.available);
  const skipped = lines.length - available.length;

  return (
    <div>
      <Button
        onClick={() => {
          for (const l of available) {
            addLine({
              key: makeLineKey(l.productId, l.selectedOptions),
              productId: l.productId,
              slug: l.slug,
              section: l.section,
              name: l.name,
              imageUrl: null,
              unitPriceKobo: l.unitPriceKobo,
              optionsTotalKobo: l.optionsTotalKobo,
              selectedOptions: l.selectedOptions,
              quantity: l.quantity,
              maxQuantity: l.maxQuantity,
            });
          }
          setDone(true);
          router.push('/cart');
        }}
        disabled={available.length === 0 || done}
      >
        <RotateCcw className="h-4 w-4" />
        {done ? 'Added to cart' : 'Reorder these items'}
      </Button>
      {skipped > 0 && (
        <p className="mt-1 text-xs text-muted">{skipped} item(s) are no longer available and were skipped.</p>
      )}
    </div>
  );
}
