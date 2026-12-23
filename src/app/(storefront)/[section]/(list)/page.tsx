import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CatalogToolbar } from '@/components/catalog/catalog-toolbar';
import { ProductCard } from '@/components/catalog/product-card';
import { isSectionSlug, SECTION_META, type SectionSlug } from '@/lib/sections';
import { sellableStock } from '@/server/cart-pricing';
import { getCategories, getSectionProducts } from '@/server/catalog';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ category?: string | string[]; q?: string | string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { section } = await params;
  if (!isSectionSlug(section)) return {};
  return {
    title: SECTION_META[section].label,
    description: SECTION_META[section].description,
  };
}

export default async function SectionPage({ params, searchParams }: PageProps) {
  const { section } = await params;
  if (!isSectionSlug(section)) notFound();
  const sectionSlug: SectionSlug = section;

  const sp = await searchParams;
  const category = typeof sp.category === 'string' ? sp.category : undefined;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) || undefined : undefined;
  const [categories, products] = await Promise.all([
    getCategories(sectionSlug),
    getSectionProducts(sectionSlug, { categorySlug: category, query: q }),
  ]);

  const meta = SECTION_META[sectionSlug];

  return (
    <div className="container-page py-8 sm:py-12">
      <header className="relative overflow-hidden rounded-card border border-border/60">
        <Image
          src={meta.photo}
          alt=""
          fill
          priority
          sizes="(min-width: 1280px) 1216px, 100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/90 to-surface/60 sm:via-surface/80 sm:to-surface/10" />
        <div className="relative max-w-xl px-5 py-10 sm:px-10 sm:py-16">
          <p className="eyebrow">{meta.tagline}</p>
          <h1 className="mt-3 text-3xl sm:text-4xl">{meta.label}</h1>
          <p className="mt-3 text-foreground/80">{meta.description}</p>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-6 sm:mt-10 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <CatalogToolbar categories={categories} />
        </aside>

        <div>
          {products.length === 0 ? (
            <div className="rounded-card border border-border bg-surface-2 p-8 text-center">
              <p>{q ? `Nothing matches “${q}”.` : 'Nothing here yet.'}</p>
              {(q || category) && (
                <Link href={`/${sectionSlug}`} className="mt-3 inline-flex min-h-11 items-center text-accent hover:underline">
                  See everything in {meta.label}
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {products.map((p) => (
                <ProductCard
                  key={p.id}
                  section={sectionSlug}
                  product={{
                    id: p.id,
                    name: p.name,
                    slug: p.slug,
                    description: p.description,
                    imageUrl: p.imageUrl,
                    categoryName: p.category.name,
                    priceKobo: p.priceKobo,
                    packSize: p.packSize,
                    hasOptions: p._count.options > 0,
                    available: sellableStock(p),
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
