import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CafeBackdrop } from '@/components/brand/cafe-backdrop';
import { ProductArt, ProductImage } from '@/components/brand/product-art';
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
        <div className="container-page relative grid gap-10 py-20 lg:grid-cols-2 lg:items-center lg:py-28">
          <div className="animate-fade-in">
            <p className="eyebrow">Supermarket · Café · Restaurant</p>
            <h1 className="mt-4 text-4xl leading-tight sm:text-5xl lg:text-6xl">
              One brand.<br />Three ways to be fed.
            </h1>
            <p className="mt-6 max-w-md text-base text-foreground/70">
              Fill your trolley, grab a fresh juice and parfait, or sit down to a full
              breakfast — order it all in a single cart, for delivery or pickup.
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
          <div className="hidden grid-cols-3 gap-3 lg:grid">
            {SECTION_SLUGS.map((slug) => (
              <ProductArt key={slug} name={SECTION_META[slug].label} section={slug} />
            ))}
          </div>
        </div>
      </section>

      {/* Section entry points */}
      <section className="container-page py-16">
        <h2 className="text-2xl">Explore Fadiva</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {SECTION_SLUGS.map((slug) => (
            <Link key={slug} href={`/${slug}`} className="group">
              <Card className="h-full overflow-hidden transition-colors group-hover:border-accent/60">
                <ProductArt name={SECTION_META[slug].label} section={slug} className="rounded-none" />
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
        <div className="container-page grid gap-8 py-16 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <h2 className="text-2xl">The Fadiva idea</h2>
          <p className="text-base leading-relaxed text-muted">
            We built Fadiva around a simple frustration: a grocery run, a coffee stop and a
            proper meal usually mean three different places. Here they share one roof, one
            kitchen standard and one checkout. Everything is prepared or picked the same day,
            and you choose whether we bring it to you or have it waiting.
          </p>
        </div>
      </section>

      {/* Featured */}
      {featured.length > 0 && (
        <section className="container-page py-16">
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

      <section className="container-page pb-8">
        <p className="rounded-card border border-border bg-surface-2 p-4 text-center text-xs text-muted">
          Prices are subject to change. A flat packaging fee applies to food (café &amp; restaurant) orders.
        </p>
      </section>
    </div>
  );
}
