import Link from 'next/link';
import { ProductImage } from '@/components/brand/product-art';
import { SwooshPhotos } from '@/components/brand/swoosh-photos';
import { BulkBread, Experience } from '@/components/site/delight';
import { buttonClass } from '@/components/ui/button';
import { Price } from '@/components/ui/primitives';
import { cn } from '@/lib/cn';
import { ARMS, DELIGHT_SECTIONS, SECTION_META } from '@/lib/sections';
import { getCategories, getFeaturedProducts, sectionSlug } from '@/server/catalog';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [featured, aisles] = await Promise.all([
    getFeaturedProducts(6).catch(() => []),
    getCategories('supermarket').catch(() => []),
  ]);

  return (
    <div>
      <section>
        <div className="container-page pb-8 pt-10 text-center sm:pt-16">
          <h1 className="mx-auto max-w-5xl text-[2rem] min-[390px]:text-[2.15rem] sm:text-6xl lg:text-7xl">
            <span className="block">Your daily needs. </span>
            <span className="block">Your favourite cravings. </span>
            <span className="block">One destination.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-lg text-muted sm:text-lg">
            Shop, eat, read or work at Jahi Plaza, Abuja. Or order here for delivery or free pickup.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/supermarket" className={buttonClass({ size: 'lg' })}>Shop the supermarket</Link>
            <Link href="/delight" className={buttonClass({ variant: 'outline', size: 'lg' })}>See food and drinks</Link>
          </div>
        </div>
        <SwooshPhotos />
      </section>

      <section className="container-page grid gap-5 pt-8 sm:pt-12 md:grid-cols-2">
        <Arm
          className="theme-ink bg-surface text-foreground"
          pill="bg-brand text-brand-fg"
          arm={ARMS.supermarket}
          text="Groceries, drinks, fresh produce and household essentials."
          href="/supermarket"
          links={aisles.slice(0, 5).map((c) => ({ href: `/supermarket?category=${c.slug}`, label: c.name }))}
        />
        <Arm
          className="bg-brand text-brand-fg"
          pill="bg-foreground text-surface"
          arm={ARMS.delight}
          text="A library café, à la carte restaurant and small bakery."
          href="/delight"
          links={DELIGHT_SECTIONS.map((slug) => ({ href: `/${slug}`, label: SECTION_META[slug].label }))}
        />
      </section>

      <div className="container-page">
        <Experience className="mt-16 sm:mt-28" />

        {featured.length > 0 && (
          <section className="mt-16 sm:mt-28">
            <h2 className="text-3xl">From the shelves and the kitchen</h2>
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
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
                    <p className="mt-2 font-semibold leading-snug group-hover:underline">{p.name}</p>
                    <Price kobo={p.priceKobo} className="text-sm text-muted" />
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <BulkBread className="mt-16 sm:mt-28" />
      </div>
    </div>
  );
}

function Arm({
  className,
  pill,
  arm,
  text,
  href,
  links,
}: {
  className: string;
  pill: string;
  arm: { name: string; slogan: string };
  text: string;
  href: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div className={cn('rounded-card p-6 sm:p-10', className)}>
      <p className={cn('slogan', pill)}>{arm.slogan}</p>
      <h2 className="mt-5 text-3xl sm:text-4xl">
        <Link href={href} className="hover:underline">{arm.name}</Link>
      </h2>
      <p className="mt-3 max-w-sm">{text}</p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="inline-flex min-h-11 items-center rounded-full border border-current px-4 text-sm font-semibold hover:bg-foreground hover:text-surface"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
