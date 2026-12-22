import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { SECTION_META, SECTION_SLUGS } from '@/lib/sections';
import { CartIndicator } from './cart-indicator';
import { MobileNav } from './mobile-nav';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/90 backdrop-blur">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-card focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg"
      >
        Skip to content
      </a>
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <MobileNav />
          <Link href="/" className="flex min-h-11 items-center">
            <Logo />
            <span className="sr-only">, home page</span>
          </Link>
        </div>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Sections">
          {SECTION_SLUGS.map((slug) => (
            <Link
              key={slug}
              href={`/${slug}`}
              className="rounded-card px-3 py-2 text-sm font-medium text-foreground/80 hover:bg-surface-3 hover:text-foreground"
            >
              {SECTION_META[slug].label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/track"
            className="hidden h-11 items-center rounded-card px-3 text-sm text-foreground/80 hover:bg-surface-3 hover:text-foreground sm:inline-flex"
          >
            Track order
          </Link>
          <CartIndicator />
        </div>
      </div>
    </header>
  );
}
