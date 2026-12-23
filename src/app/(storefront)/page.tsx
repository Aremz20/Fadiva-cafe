import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CafeBackdrop } from '@/components/brand/cafe-backdrop';
import { ProductImage } from '@/components/brand/product-art';
import { buttonClass } from '@/components/ui/button';
import { Card, Price } from '@/components/ui/primitives';
import { getFeaturedProducts, sectionSlug } from '@/server/catalog';
import { SECTION_META, SECTION_SLUGS } from '@/lib/sections';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const featured = await getFeaturedProducts(6).catch(() => []);

  return (
    <div>
      {/* Hero — live café backdrop */}
      <section className="relative overflow-hidden border-b border-border/60">
        <CafeBackdrop />
        <div className="container-page relative pb-12 pt-[16.5rem] sm:pb-16 sm:pt-[21rem] lg:py-36">
          <div className="animate-fade-in lg:max-w-xl">
            <p className="eyebrow">Supermarket · Café · Restaurant</p>
            <h1 className="mt-4 text-3xl leading-tight sm:text-5xl lg:text-6xl">
              One brand.<br />Three ways to be fed.
            </h1>
            <p className="mt-6 max-w-md text-base text-foreground/70">
              Groceries, fresh juice and a full breakfast in a single cart, for delivery or pickup.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/supermarket" className={buttonClass({ size: 'lg' })}>
                Start shopping <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/restaurant" className={buttonClass({ variant: 'outline', size: 'lg' })}>
                See the menu
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section entry points */}
      <section className="container-page py-12 sm:py-16">
        <h2 className="text-2xl">Explore Fadiva</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {SECTION_SLUGS.map((slug) => (
            <Link key={slug} href={`/${slug}`} className="group">
              <Card className="h-full overflow-hidden transition-colors group-hover:border-accent/60">
                <div className="relative aspect-[16/10] overflow-hidden bg-surface-3 md:aspect-[4/3]">
                  <Image
                    src={SECTION_META[slug].photo}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 33vw, 100vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                  />
                </div>
                <div className="p-5">
                  <h3 className="text-xl">{SECTION_META[slug].label}</h3>
                  <p className="mt-2 text-sm text-muted">{SECTION_META[slug].description}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent">
                    Browse <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Brand story */}
      <section className="border-y border-border/60 bg-surface-2">
        <div className="container-page grid gap-6 py-12 sm:py-16 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <h2 className="text-2xl">The Fadiva idea</h2>
          <p className="text-base leading-relaxed text-muted">
            A grocery run, a coffee stop and a proper meal usually mean three different places.
            Here they share one roof and one checkout. You choose whether we bring it to you or
            have it waiting.
          </p>
        </div>
      </section>

      {/* Featured */}
      {featured.length > 0 && (
        <section className="container-page py-12 sm:py-16">
          <h2 className="text-2xl">Picked for you</h2>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {featured.map((p) => {
              const slug = sectionSlug(p.section);
              return (
                <Link key={p.id} href={`/${slug}/${p.slug}`} className="group">
                  <ProductImage
                    name={p.name}
                    section={slug}
                    imageUrl={p.imageUrl}
                    sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw"
                  />
                  <p className="mt-2 text-sm font-medium group-hover:text-accent">{p.name}</p>
                  <Price kobo={p.priceKobo} className="text-sm text-muted" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

    </div>
  );
}
