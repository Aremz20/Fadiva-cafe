import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { cn } from '@/lib/cn';
import { ARMS, DELIGHT_SECTIONS, SECTION_META } from '@/lib/sections';
import { CartIndicator } from './cart-indicator';
import { MobileNav } from './mobile-nav';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-surface">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-card focus:bg-brand focus:px-4 focus:py-2 focus:text-brand-fg"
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
          <NavLink href="/supermarket">Supermarket</NavLink>
          <NavLink href="/delight">{ARMS.delight.name}</NavLink>
          <span className="mx-2 hidden h-5 border-l-2 border-brand lg:block" aria-hidden="true" />
          {DELIGHT_SECTIONS.map((slug) => (
            <NavLink key={slug} href={`/${slug}`} className="hidden lg:block">{SECTION_META[slug].label}</NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <Link
            href="/track"
            className="hidden h-11 items-center rounded-card px-3 text-sm text-foreground/80 hover:bg-brand hover:text-foreground sm:inline-flex"
          >
            Track order
          </Link>
          <CartIndicator />
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn('rounded-card px-3 py-2 text-sm font-semibold hover:bg-brand', className)}>
      {children}
    </Link>
  );
}
