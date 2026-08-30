import Link from 'next/link';
import { ProductImage } from '@/components/brand/product-art';
import { Badge, Card, Price } from '@/components/ui/primitives';
import type { SectionSlug } from '@/lib/sections';
import { QuickAddButton } from './quick-add-button';

export interface ProductCardData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  categoryName?: string;
  priceKobo: number;
  packSize: string | null;
  hasOptions: boolean;
  trackInventory: boolean;
  stockOnHand: number;
}

export function ProductCard({ section, product }: { section: SectionSlug; product: ProductCardData }) {
  const soldOut = product.trackInventory && product.stockOnHand <= 0;
  const href = `/${section}/${product.slug}`;

  return (
    <Card className="flex flex-col overflow-hidden">
      <Link href={href} className="block">
        <div className="relative">
          <ProductImage
            name={product.name}
            section={section}
            category={product.categoryName}
            imageUrl={product.imageUrl}
            className="rounded-none"
          />
          {soldOut && (
            <span className="absolute inset-0 flex items-center justify-center bg-charcoal-950/60 text-sm font-semibold uppercase tracking-wide text-foreground">
              Sold out
            </span>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <Link href={href}>
          <h3 className="text-base font-medium leading-snug hover:text-accent">{product.name}</h3>
        </Link>
        {product.packSize && (
          <span className="mt-1 text-xs text-muted">{product.packSize}</span>
        )}
        {product.description && (
          <p className="mt-1.5 line-clamp-2 text-sm text-muted">{product.description}</p>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <Price kobo={product.priceKobo} className="font-medium" />
          {product.trackInventory && product.stockOnHand > 0 && product.stockOnHand <= 5 && (
            <Badge tone="warning">{product.stockOnHand} left</Badge>
          )}
        </div>
        <div className="mt-3">
          {product.hasOptions ? (
            <Link
              href={href}
              className="inline-flex h-9 w-full items-center justify-center rounded-card border border-accent/60 text-sm font-medium text-accent hover:bg-accent/10"
            >
              Choose options
            </Link>
          ) : (
            <QuickAddButton
              section={section}
              product={{
                id: product.id,
                slug: product.slug,
                name: product.name,
                priceKobo: product.priceKobo,
                imageUrl: product.imageUrl,
                maxQuantity: product.trackInventory ? product.stockOnHand : undefined,
              }}
              disabled={soldOut}
            />
          )}
        </div>
      </div>
    </Card>
  );
}
