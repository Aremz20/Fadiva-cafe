import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CatalogToolbar } from '@/components/catalog/catalog-toolbar';
import { ProductCard } from '@/components/catalog/product-card';
import { isSectionSlug, SECTION_META, type SectionSlug } from '@/lib/sections';
import { getCategories, getSectionProducts } from '@/server/catalog';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ category?: string; q?: string }>;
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

  const { category, q } = await searchParams;
  const [categories, products] = await Promise.all([
    getCategories(sectionSlug),
    getSectionProducts(sectionSlug, { categorySlug: category, query: q }),
  ]);

  const meta = SECTION_META[sectionSlug];

  return (
    <div className="container-page py-12">
      <header className="max-w-2xl">
        <p className="eyebrow">{meta.tagline}</p>
        <h1 className="mt-3 text-3xl sm:text-4xl">{meta.label}</h1>
        <p className="mt-3 text-muted">{meta.description}</p>
      </header>

      <div className="mt-10 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <CatalogToolbar categories={categories} />
        </aside>

        <div>
          {products.length === 0 ? (
            <p className="rounded-card border border-border bg-surface-2 p-8 text-center text-muted">
              Nothing here yet. Try a different category or search.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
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
                    trackInventory: p.trackInventory,
                    stockOnHand: p.stockOnHand,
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
