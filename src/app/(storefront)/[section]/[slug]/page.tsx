import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { ProductImage } from '@/components/brand/product-art';
import { ProductDetailForm } from '@/components/catalog/product-detail-form';
import { Badge } from '@/components/ui/primitives';
import { isSectionSlug, SECTION_META, type SectionSlug } from '@/lib/sections';
import { getProductBySlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ section: string; slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { section, slug } = await params;
  if (!isSectionSlug(section)) return {};
  const product = await getProductBySlug(section, slug).catch(() => null);
  if (!product) return {};
  return {
    title: product.name,
    description: product.description ?? SECTION_META[section].description,
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { section, slug } = await params;
  if (!isSectionSlug(section)) notFound();
  const sectionSlug: SectionSlug = section;

  const product = await getProductBySlug(sectionSlug, slug);
  if (!product || !product.isAvailable) notFound();

  return (
    <div className="container-page py-10">
      <nav className="flex items-center gap-1 text-xs text-muted" aria-label="Breadcrumb">
        <Link href={`/${sectionSlug}`} className="hover:text-accent">
          {SECTION_META[sectionSlug].label}
        </Link>
        <ChevronRight className="h-3 w-3" />
        <Link href={`/${sectionSlug}?category=${product.category.slug}`} className="hover:text-accent">
          {product.category.name}
        </Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-foreground/80">{product.name}</span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-2">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <ProductImage
            name={product.name}
            section={sectionSlug}
            category={product.category.name}
            imageUrl={product.imageUrl}
            sizes="(min-width: 1024px) 45vw, 100vw"
            priority
          />
        </div>

        <div>
          <p className="eyebrow">{product.category.name}</p>
          <h1 className="mt-2 text-3xl sm:text-4xl">{product.name}</h1>
          {product.packSize && <p className="mt-1 text-sm text-muted">{product.packSize}</p>}

          {product.description && (
            <p className="mt-4 leading-relaxed text-muted">{product.description}</p>
          )}

          {product.section === 'SUPERMARKET' && product.sku && (
            <p className="mt-3 text-xs text-muted">SKU {product.sku}</p>
          )}
          {product.trackInventory && product.stockOnHand > 0 && product.stockOnHand <= 5 && (
            <Badge tone="warning" className="mt-3">Only {product.stockOnHand} left</Badge>
          )}

          <hr className="my-6 border-border" />

          <ProductDetailForm
            product={{
              id: product.id,
              slug: product.slug,
              name: product.name,
              section: sectionSlug,
              priceKobo: product.priceKobo,
              imageUrl: product.imageUrl,
              trackInventory: product.trackInventory,
              stockOnHand: product.stockOnHand,
              options: product.options.map((o) => ({
                id: o.id,
                name: o.name,
                required: o.required,
                minSelect: o.minSelect,
                maxSelect: o.maxSelect,
                values: o.values.map((v) => ({
                  id: v.id,
                  label: v.label,
                  priceDeltaKobo: v.priceDeltaKobo,
                  isDefault: v.isDefault,
                  isAvailable: v.isAvailable,
                })),
              })),
            }}
          />

          <p className="mt-6 text-xs text-muted">
            Prices are subject to change.
            {SECTION_META[sectionSlug].label !== 'Supermarket' &&
              ' A flat packaging fee applies to food orders.'}
          </p>
        </div>
      </div>
    </div>
  );
}
