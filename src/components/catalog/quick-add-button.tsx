'use client';

import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCart } from '@/lib/cart-store';
import type { SectionSlug } from '@/lib/sections';

interface QuickAddProduct {
  id: string;
  slug: string;
  name: string;
  priceKobo: number;
  imageUrl: string | null;
  maxQuantity?: number;
}

export function QuickAddButton({
  section,
  product,
  disabled,
}: {
  section: SectionSlug;
  product: QuickAddProduct;
  disabled?: boolean;
}) {
  const addLine = useCart((s) => s.addLine);
  const [added, setAdded] = useState(false);

  return (
    <Button
      variant={added ? 'outline' : 'primary'}
      className="w-full"
      disabled={disabled}
      onClick={() => {
        addLine({
          productId: product.id,
          slug: product.slug,
          section,
          name: product.name,
          imageUrl: product.imageUrl,
          unitPriceKobo: product.priceKobo,
          optionsTotalKobo: 0,
          selectedOptions: [],
          quantity: 1,
          maxQuantity: product.maxQuantity,
        });
        setAdded(true);
        setTimeout(() => setAdded(false), 1400);
      }}
    >
      {added ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
      <span aria-live="polite">{added ? 'Added' : 'Add'}</span>
      <span className="sr-only">{product.name}</span>
    </Button>
  );
}
